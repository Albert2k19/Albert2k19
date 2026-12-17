/**
 * Virtual try-on (slide 13, "Saat pengguna mengetuk Coba"):
 * 1. cek kuota & cache  2. susun kolase referensi  3. generate (GPT Image 2.5 via fal)
 * 4. simpan & catat biaya, potong kuota saat berhasil  5. kirim notifikasi.
 * Ditolak filter keamanan → otomatis ke Nano Banana 2, kuota tidak dipotong.
 */
import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";
import {
  CATEGORY_LABEL,
  OCCASION_LABEL,
  OUTFIT_SLOTS,
  isCategory,
  isColor,
  isOccasion,
  isPattern,
  type Category,
  type Occasion,
  type TryOnDTO,
} from "@moodis/shared";
import { items, profiles, tryons } from "../db/schema";
import { sha256Hex } from "../lib/crypto";
import { extFor } from "../lib/dataurl";
import { newId } from "../lib/ids";
import { AppError, notFound } from "../lib/errors";
import { figureSvg, svgBytes } from "../lib/illustrations";
import { SafetyBlockedError, type ImageInput, type ImageOutput } from "../ai/types";
import type { Deps } from "../deps";
import { getItemsByIds, loadImage, toItemDTOs, type ItemRow } from "./items";
import { ensureProfile, requireConsent } from "./profile";
import { assertTryonAvailable, chargeTryon, tryonRemaining } from "./quota";
import { record } from "./ledger";

export type TryonRow = typeof tryons.$inferSelect;

/** Maksimal ulang gratis per try-on asli (anti-penyalahgunaan). */
export const MAX_FREE_RETRIES = 3;

const MOODIS_AVATAR_KEY = "system/moodis-avatar.svg";

function sortBySlot(rows: ItemRow[]): ItemRow[] {
  const order = (c: string) => {
    const i = (OUTFIT_SLOTS as readonly string[]).indexOf(c);
    return i < 0 ? 99 : i;
  };
  return [...rows].sort((a, b) => order(a.category) - order(b.category));
}

export function buildTryonPrompt(rows: ItemRow[], occasion: Occasion | null, hijab: boolean): string {
  const lines = sortBySlot(rows).map((r) => {
    const cat = isCategory(r.category) ? CATEGORY_LABEL[r.category] : r.category;
    const colors = r.colors.join("/") || "sesuai gambar";
    const pattern = r.pattern !== "polos" ? `, motif ${r.pattern}` : "";
    return `- ${cat}: ${r.name} (warna ${colors}${pattern})`;
  });
  return [
    "Dress the person in the first image with EXACTLY the garments shown in the reference image(s).",
    "Keep the person's face, skin tone, body shape and pose unchanged. Full body, head to toe, portrait 3:4,",
    "plain light-beige studio background, natural soft light, photorealistic. Preserve garment colors, patterns (batik/tenun motifs) and fabric texture faithfully.",
    hijab
      ? "The person wears a hijab: keep the hijab fully intact and covering hair and neck; do not reveal hair."
      : "",
    occasion ? `Styling context: ${OCCASION_LABEL[occasion]} in Indonesia.` : "",
    "Garments:",
    ...lines,
  ]
    .filter(Boolean)
    .join("\n");
}

async function cacheKeyFor(avatar: "self" | "moodis", userId: string, avatarVersion: number, itemIds: string[]) {
  const ids = [...itemIds].sort().join(",");
  return sha256Hex(avatar === "self" ? `self:${userId}:v${avatarVersion}:${ids}` : `moodis:${ids}`);
}

export async function toTryonDTO(deps: Deps, row: TryonRow, viewerId: string): Promise<TryOnDTO> {
  const rows = await getItemsByIds(deps, viewerId, row.itemIds);
  const missing = rows.filter((r) => r.ownerId !== viewerId);
  const profile = await ensureProfile(deps, viewerId);
  const rem = await tryonRemaining(deps, profile);
  return {
    id: row.id,
    status: row.status,
    avatar: row.avatar,
    occasion: isOccasion(row.occasion) ? row.occasion : null,
    imageUrl: row.status === "succeeded" ? await deps.media.url(row.resultKey) : null,
    items: await toItemDTOs(deps, rows),
    missingItems: await toItemDTOs(deps, missing),
    cached: false,
    provider: row.provider,
    error: row.error,
    createdAt: row.createdAt.toISOString(),
    remaining: Math.max(0, rem.remaining - rem.inflight),
  };
}

export async function requestTryon(
  deps: Deps,
  userId: string,
  input: { itemIds: string[]; avatar: "self" | "moodis"; occasion?: Occasion },
): Promise<TryOnDTO> {
  const uniqueIds = [...new Set(input.itemIds)];
  const rows = await getItemsByIds(deps, userId, uniqueIds);
  if (rows.length !== uniqueIds.length) throw notFound("Sebagian item");
  if (rows.some((r) => r.status !== "ready")) {
    throw new AppError("CONFLICT", "Sebagian item masih diproses. Coba lagi sebentar.");
  }
  const categories = rows.map((r) => r.category);
  if (new Set(categories).size !== categories.length) {
    throw new AppError("VALIDATION", "Pilih satu item untuk setiap jenis (mis. satu atasan, satu bawahan).");
  }

  const profile = await ensureProfile(deps, userId);
  if (input.avatar === "moodis") {
    // Avatar Moodis dibuat sekali per kombinasi produk dan dipakai ulang semua pengguna
    if (rows.some((r) => r.source !== "catalog")) {
      throw new AppError("VALIDATION", "Avatar Moodis hanya untuk produk katalog. Pakai avatarmu untuk item lemari.");
    }
  } else {
    requireConsent(profile);
    if (profile.avatarStatus !== "ready" || !profile.avatarKey) {
      throw new AppError("AVATAR_REQUIRED", "Buat avatarmu dulu sebelum mencoba outfit.");
    }
  }

  const cacheKey = await cacheKeyFor(input.avatar, userId, profile.avatarVersion, uniqueIds);
  const owner = input.avatar === "self" ? userId : null;
  const existing = await deps.db
    .select()
    .from(tryons)
    .where(
      and(
        eq(tryons.cacheKey, cacheKey),
        inArray(tryons.status, ["succeeded", "queued", "processing"]),
        owner ? eq(tryons.userId, owner) : isNull(tryons.userId),
      ),
    )
    .orderBy(desc(tryons.createdAt))
    .limit(1);
  if (existing[0]) {
    // Kombinasi yang sama langsung ditampilkan tanpa biaya
    const dto = await toTryonDTO(deps, existing[0], userId);
    return { ...dto, cached: existing[0].status === "succeeded" };
  }

  if (input.avatar === "self") await assertTryonAvailable(deps, profile);

  const id = newId("try");
  const [row] = await deps.db
    .insert(tryons)
    .values({
      id,
      userId: owner,
      avatar: input.avatar,
      cacheKey,
      itemIds: uniqueIds,
      occasion: input.occasion ?? null,
      status: "queued",
      createdAt: deps.now(),
    })
    .returning();
  await deps.jobs.enqueue({ type: "tryon", tryonId: id });
  const fresh = await deps.db.query.tryons.findFirst({ where: eq(tryons.id, id) });
  return toTryonDTO(deps, fresh ?? row!, userId);
}

/** "Hasil kurang pas? Ulang gratis" — tidak memotong kuota; keluhan jadi data kualitas. */
export async function retryTryon(deps: Deps, userId: string, tryonId: string, reason?: string): Promise<TryOnDTO> {
  const original = await deps.db.query.tryons.findFirst({ where: and(eq(tryons.id, tryonId), eq(tryons.userId, userId)) });
  if (!original) throw notFound("Try-on");
  if (original.status === "queued" || original.status === "processing") {
    throw new AppError("CONFLICT", "Try-on masih diproses.");
  }
  const rootId = original.retryOf ?? original.id;
  const retries = await deps.db.select({ n: count() }).from(tryons).where(eq(tryons.retryOf, rootId));
  if ((retries[0]?.n ?? 0) >= MAX_FREE_RETRIES) {
    throw new AppError("QUOTA_EXCEEDED", `Ulang gratis maksimal ${MAX_FREE_RETRIES} kali untuk outfit ini.`);
  }
  const id = newId("try");
  await deps.db.insert(tryons).values({
    id,
    userId,
    avatar: original.avatar,
    cacheKey: original.cacheKey,
    itemIds: original.itemIds,
    occasion: original.occasion,
    status: "queued",
    retryOf: rootId,
    retryReason: reason ?? null,
    createdAt: deps.now(),
  });
  await deps.jobs.enqueue({ type: "tryon", tryonId: id });
  const row = await deps.db.query.tryons.findFirst({ where: eq(tryons.id, id) });
  return toTryonDTO(deps, row!, userId);
}

export async function getTryon(deps: Deps, userId: string, tryonId: string): Promise<TryOnDTO> {
  const row = await deps.db.query.tryons.findFirst({ where: eq(tryons.id, tryonId) });
  if (!row || (row.userId !== null && row.userId !== userId)) throw notFound("Try-on");
  return toTryonDTO(deps, row, userId);
}

export async function listTryons(deps: Deps, userId: string, limit = 30): Promise<TryOnDTO[]> {
  const rows = await deps.db
    .select()
    .from(tryons)
    .where(and(eq(tryons.userId, userId), eq(tryons.status, "succeeded")))
    .orderBy(desc(tryons.createdAt))
    .limit(limit);
  return Promise.all(rows.map((r) => toTryonDTO(deps, r, userId)));
}

async function moodisAvatar(deps: Deps): Promise<ImageInput> {
  let blob = await deps.blob.get(MOODIS_AVATAR_KEY);
  if (!blob) {
    const bytes = svgBytes(
      figureSvg({
        top: { category: "atasan", colors: ["krem"], pattern: "polos" },
        bottom: { category: "bawahan", colors: ["krem"], pattern: "polos" },
      }),
    );
    await deps.blob.put(MOODIS_AVATAR_KEY, bytes, "image/svg+xml");
    blob = { bytes, mime: "image/svg+xml" };
  }
  return { ...blob, url: (await deps.media.url(MOODIS_AVATAR_KEY))! };
}

/** Pekerjaan antrean: menjalankan langkah 2–5. */
export async function runTryon(deps: Deps, tryonId: string): Promise<void> {
  const row = await deps.db.query.tryons.findFirst({ where: eq(tryons.id, tryonId) });
  if (!row || (row.status !== "queued" && row.status !== "processing")) return;
  await deps.db.update(tryons).set({ status: "processing" }).where(eq(tryons.id, tryonId));

  const fail = async (status: "failed" | "blocked", message: string) => {
    await deps.db
      .update(tryons)
      .set({ status, error: message, completedAt: deps.now() })
      .where(eq(tryons.id, tryonId));
  };

  try {
    let avatar: ImageInput;
    let hijab = false;
    let profile: typeof profiles.$inferSelect | undefined;
    if (row.avatar === "self") {
      profile = await deps.db.query.profiles.findFirst({ where: eq(profiles.userId, row.userId!) });
      if (!profile?.avatarKey) return fail("failed", "Avatar tidak ditemukan");
      avatar = await loadImage(deps, profile.avatarKey);
    } else {
      avatar = await moodisAvatar(deps);
    }

    const rows = await deps.db.select().from(items).where(inArray(items.id, row.itemIds));
    if (rows.length !== row.itemIds.length) return fail("failed", "Sebagian item sudah dihapus");
    const sorted = sortBySlot(rows);
    hijab = sorted.some((r) => r.category === "hijab");

    // Langkah 2: kolase referensi dari cutout per slot
    const cutouts = await Promise.all(sorted.map((r) => loadImage(deps, r.cutoutKey ?? r.imageKey, r.externalImageUrl)));
    let references: ImageInput[] = cutouts;
    try {
      const collage = await deps.ai.vision.collage(cutouts);
      if (collage) {
        await record(deps, { userId: row.userId, task: "collage", provider: collage.provider, model: collage.model, costUsd: collage.costUsd, ok: true });
        const key = `${row.userId ? `u/${row.userId}` : "system"}/collages/${row.id}.${extFor(collage.value.mime)}`;
        await deps.blob.put(key, collage.value.bytes, collage.value.mime);
        references = [{ ...collage.value, url: (await deps.media.url(key))! }];
      }
    } catch (e) {
      console.warn("[tryon] kolase gagal, memakai gambar terpisah", e);
    }

    const req = {
      avatar,
      references,
      items: sorted.map((r) => ({
        category: (isCategory(r.category) ? r.category : "atasan") as Category,
        name: r.name,
        colors: r.colors.filter(isColor),
        pattern: isPattern(r.pattern) ? r.pattern : "polos",
      })),
      prompt: buildTryonPrompt(sorted, isOccasion(row.occasion) ? row.occasion : null, hijab),
      hijab,
    } as const;

    // Langkah 3: generate; cadangan otomatis saat ditolak filter keamanan
    let output: ImageOutput;
    let provider: string;
    let costUsd = 0;
    try {
      const res = await deps.ai.generator.tryOn({ ...req, items: [...req.items], references: [...req.references] });
      await record(deps, { userId: row.userId, task: "tryon", provider: res.provider, model: res.model, costUsd: res.costUsd, ok: true, meta: { tryonId } });
      output = res.value;
      provider = `${res.provider}:${res.model}`;
      costUsd += res.costUsd;
    } catch (e) {
      if (!(e instanceof SafetyBlockedError)) throw e;
      await record(deps, { userId: row.userId, task: "tryon", provider: deps.ai.generator.name, model: deps.ai.generator.name, costUsd: 0, ok: false, meta: { tryonId, safety: true } });
      try {
        const res = await deps.ai.fallbackGenerator.tryOn({ ...req, items: [...req.items], references: [...req.references] });
        await record(deps, { userId: row.userId, task: "tryon_fallback", provider: res.provider, model: res.model, costUsd: res.costUsd, ok: true, meta: { tryonId } });
        output = res.value;
        provider = `${res.provider}:${res.model}`;
        costUsd += res.costUsd;
      } catch (e2) {
        if (e2 instanceof SafetyBlockedError) {
          return fail("blocked", "Outfit ini tidak bisa diproses. Kuota tidak dipotong.");
        }
        throw e2;
      }
    }

    // Langkah 4: simpan ke R2, potong kuota hanya saat berhasil
    const resultKey = `${row.userId ? `u/${row.userId}` : "system"}/tryons/${row.id}.${extFor(output.mime)}`;
    await deps.blob.put(resultKey, output.bytes, output.mime);
    let chargedFrom: "period" | "bonus" | null = null;
    if (row.avatar === "self" && !row.retryOf && row.userId) {
      chargedFrom = await chargeTryon(deps, row.userId);
    }
    await deps.db
      .update(tryons)
      .set({ status: "succeeded", resultKey, provider, costUsd, chargedFrom, error: null, completedAt: deps.now() })
      .where(eq(tryons.id, tryonId));

    // Langkah 5: notifikasi (proses asinkron, pengguna tidak menunggu di layar)
    if (profile?.pushToken) {
      await deps.notifier.send({
        to: profile.pushToken,
        title: "Try-on siap ✨",
        body: "Outfit kamu sudah dipakaikan ke avatar. Yuk lihat hasilnya!",
        data: { url: `/tryon/${row.id}` },
      });
    }
  } catch (e) {
    console.error("[tryon] gagal", tryonId, e);
    await fail("failed", "Try-on gagal diproses. Kuota tidak dipotong, silakan coba lagi.");
  }
}
