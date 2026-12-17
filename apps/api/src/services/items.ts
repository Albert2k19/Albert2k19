/**
 * Item: lemari pengguna dan katalog produk sebagai entitas yang sama (slide 12),
 * sehingga satu mesin pencarian, satu kolase, dan satu try-on melayani keduanya.
 */
import { and, cosineDistance, desc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import {
  isCategory,
  isColor,
  isOccasion,
  isPattern,
  isStyle,
  type Category,
  type ItemDTO,
} from "@moodis/shared";
import { items } from "../db/schema";
import { newId } from "../lib/ids";
import { AppError, notFound } from "../lib/errors";
import { extFor, type Blobish } from "../lib/dataurl";
import type { Deps } from "../deps";
import type { ImageInput, ItemTags } from "../ai/types";
import { tracked } from "./ledger";

export type ItemRow = typeof items.$inferSelect;

export async function toItemDTO(deps: Deps, row: ItemRow): Promise<ItemDTO> {
  const imageUrl = row.imageKey ? await deps.media.url(row.imageKey) : row.externalImageUrl;
  const cutoutUrl = row.cutoutKey ? await deps.media.url(row.cutoutKey) : imageUrl;
  return {
    id: row.id,
    source: row.source,
    status: row.status,
    name: row.name,
    category: isCategory(row.category) ? row.category : "atasan",
    colors: row.colors.filter(isColor),
    pattern: isPattern(row.pattern) ? row.pattern : "polos",
    occasions: row.occasions.filter(isOccasion),
    styles: row.styles.filter(isStyle),
    imageUrl,
    cutoutUrl,
    priceIdr: row.priceIdr,
    shopName: row.shopName,
    isLocalBrand: row.isLocalBrand,
    buyUrl: row.source === "catalog" && row.affiliateUrl ? `${deps.config.goUrl.replace(/\/$/, "")}/${row.id}` : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toItemDTOs(deps: Deps, rows: ItemRow[]): Promise<ItemDTO[]> {
  return Promise.all(rows.map((r) => toItemDTO(deps, r)));
}

/** Item yang boleh diakses pengguna: miliknya sendiri atau katalog aktif. */
export function accessibleTo(userId: string) {
  return or(eq(items.ownerId, userId), and(isNull(items.ownerId), eq(items.source, "catalog"), eq(items.active, true)));
}

export async function getItemsByIds(deps: Deps, userId: string, ids: string[]): Promise<ItemRow[]> {
  if (ids.length === 0) return [];
  const rows = await deps.db.select().from(items).where(and(inArray(items.id, ids), accessibleTo(userId)));
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => byId.get(id)).filter((r): r is ItemRow => Boolean(r));
}

export async function listWardrobe(deps: Deps, userId: string, category?: Category): Promise<ItemRow[]> {
  return deps.db
    .select()
    .from(items)
    .where(
      and(
        eq(items.ownerId, userId),
        eq(items.source, "wardrobe"),
        category ? eq(items.category, category) : undefined,
      ),
    )
    .orderBy(desc(items.createdAt));
}

export async function createWardrobeItem(deps: Deps, userId: string, image: Blobish): Promise<ItemRow> {
  const id = newId("itm");
  const key = `u/${userId}/items/${id}.${extFor(image.mime)}`;
  await deps.blob.put(key, image.bytes, image.mime);
  const now = deps.now();
  const [row] = await deps.db
    .insert(items)
    .values({ id, ownerId: userId, source: "wardrobe", status: "processing", imageKey: key, createdAt: now, updatedAt: now })
    .returning();
  await deps.jobs.enqueue({ type: "process_item", itemId: id });
  return (await deps.db.query.items.findFirst({ where: eq(items.id, id) })) ?? row!;
}

export async function loadImage(deps: Deps, key: string | null, externalUrl?: string | null): Promise<ImageInput> {
  if (key) {
    const blob = await deps.blob.get(key);
    if (!blob) throw new AppError("NOT_FOUND", "Gambar tidak ditemukan");
    return { bytes: blob.bytes, mime: blob.mime, url: (await deps.media.url(key))! };
  }
  if (externalUrl) {
    const r = await fetch(externalUrl);
    if (!r.ok) throw new Error(`Gagal mengunduh gambar (${r.status})`);
    return {
      bytes: new Uint8Array(await r.arrayBuffer()),
      mime: r.headers.get("content-type") ?? "image/jpeg",
      url: externalUrl,
    };
  }
  throw new AppError("NOT_FOUND", "Item tidak punya gambar");
}

/**
 * Pipeline "saat gambar masuk" (slide 13): VLM tag → (SAM 3 jika dipakai orang) → matting → embedding.
 * Berjalan sekali per gambar; hasilnya dipakai ulang oleh pencarian, scan, kolase, dan try-on.
 */
export async function processItem(deps: Deps, itemId: string): Promise<void> {
  const row = await deps.db.query.items.findFirst({ where: eq(items.id, itemId) });
  if (!row) return;
  const userId = row.ownerId;
  try {
    const image = await loadImage(deps, row.imageKey, row.externalImageUrl);
    const tags: ItemTags = row.tagsCorrected
      ? {
          name: row.name,
          category: isCategory(row.category) ? row.category : "atasan",
          colors: row.colors.filter(isColor),
          pattern: isPattern(row.pattern) ? row.pattern : "polos",
          occasions: row.occasions.filter(isOccasion),
          styles: row.styles.filter(isStyle),
          background: "plain",
        }
      : await tracked(deps, userId, "tagging", () => deps.ai.tagger.tagItem(image), { itemId });

    // Katalog dengan nama dari toko lebih informatif daripada nama dari VLM
    if (row.source === "catalog" && row.name && row.name !== "Item baru") tags.name = row.name;

    let source = image;
    if (tags.background === "worn") {
      const seg = await tracked(deps, userId, "segmentation", () => deps.ai.vision.segment(image, `${tags.name} (${tags.category})`), { itemId });
      source = { ...seg, url: image.url };
    }
    const cut = await tracked(deps, userId, "matting", () => deps.ai.vision.matte(source), { itemId });
    const cutoutKey = `${row.ownerId ? `u/${row.ownerId}` : "c"}/cutouts/${row.id}.${extFor(cut.mime)}`;
    await deps.blob.put(cutoutKey, cut.bytes, cut.mime);
    const cutInput: ImageInput = { bytes: cut.bytes, mime: cut.mime, url: (await deps.media.url(cutoutKey))! };
    const embedding = await tracked(deps, userId, "embedding", () => deps.ai.vision.embedImage(cutInput, tags), { itemId });

    await deps.db
      .update(items)
      .set({
        status: "ready",
        name: tags.name,
        category: tags.category,
        colors: tags.colors,
        pattern: tags.pattern,
        occasions: tags.occasions,
        styles: tags.styles,
        cutoutKey,
        embedding,
        error: null,
        updatedAt: deps.now(),
      })
      .where(eq(items.id, itemId));
  } catch (e) {
    console.error("[pipeline] gagal memproses item", itemId, e);
    await deps.db
      .update(items)
      .set({ status: "failed", error: e instanceof Error ? e.message.slice(0, 300) : "Gagal diproses", updatedAt: deps.now() })
      .where(eq(items.id, itemId));
  }
}

export async function updateItemTags(
  deps: Deps,
  userId: string,
  itemId: string,
  patch: Partial<Pick<ItemRow, "name" | "category" | "colors" | "pattern" | "occasions" | "styles">>,
): Promise<ItemRow> {
  const row = await deps.db.query.items.findFirst({ where: and(eq(items.id, itemId), eq(items.ownerId, userId)) });
  if (!row) throw notFound("Item");
  const [updated] = await deps.db
    .update(items)
    .set({ ...patch, tagsCorrected: true, updatedAt: deps.now() })
    .where(eq(items.id, itemId))
    .returning();
  // Embedding ikut diperbarui agar pencarian memakai tag yang sudah dikoreksi
  if (updated && updated.status === "ready" && updated.cutoutKey) {
    await deps.jobs.enqueue({ type: "process_item", itemId });
  }
  return updated!;
}

export async function deleteItem(deps: Deps, userId: string, itemId: string) {
  const row = await deps.db.query.items.findFirst({ where: and(eq(items.id, itemId), eq(items.ownerId, userId)) });
  if (!row) throw notFound("Item");
  await deps.db.delete(items).where(eq(items.id, itemId));
  await deps.blob.delete([row.imageKey, row.cutoutKey].filter((k): k is string => Boolean(k)));
}

/** Pencarian vektor (pgvector, jarak kosinus) di lemari pengguna atau katalog. */
export async function searchSimilar(
  deps: Deps,
  opts: {
    embedding: number[];
    scope: { kind: "wardrobe"; userId: string } | { kind: "catalog" };
    category?: Category;
    limit?: number;
    excludeIds?: string[];
  },
): Promise<Array<ItemRow & { distance: number }>> {
  const distance = cosineDistance(items.embedding, opts.embedding);
  const scopeWhere =
    opts.scope.kind === "wardrobe"
      ? and(eq(items.ownerId, opts.scope.userId), eq(items.source, "wardrobe"))
      : and(isNull(items.ownerId), eq(items.source, "catalog"), eq(items.active, true));
  const rows = await deps.db
    .select({ item: items, distance: sql<number>`${distance}` })
    .from(items)
    .where(
      and(
        scopeWhere,
        eq(items.status, "ready"),
        isNotNull(items.embedding),
        opts.category ? eq(items.category, opts.category) : undefined,
        opts.excludeIds?.length ? sql`${items.id} not in ${opts.excludeIds}` : undefined,
      ),
    )
    .orderBy(distance)
    .limit(opts.limit ?? 5);
  return rows.map((r) => ({ ...r.item, distance: Number(r.distance) }));
}
