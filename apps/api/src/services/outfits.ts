/**
 * "Buat outfit" (slide 9): pilih satu item, acara, dan gaya → 3 outfit dengan skor kecocokan.
 * Penyusunan berbasis aturan (tanpa model generatif) supaya cepat dan hampir tanpa biaya:
 * kecocokan acara/gaya + harmoni warna + kedekatan embedding dengan item awal.
 */
import { and, eq, isNull } from "drizzle-orm";
import {
  OCCASION_LABEL,
  STYLE_LABEL,
  type Category,
  type Color,
  type Occasion,
  type OutfitDTO,
  type Style,
} from "@moodis/shared";
import { items, outfits } from "../db/schema";
import { newId } from "../lib/ids";
import { AppError, notFound } from "../lib/errors";
import type { Deps } from "../deps";
import { getItemsByIds, toItemDTOs, type ItemRow } from "./items";

const NEUTRALS: ReadonlySet<Color> = new Set(["hitam", "putih", "krem", "coklat", "abu", "navy"]);

/** Pasangan warna non-netral yang serasi. */
const HARMONY: Array<[Color, Color]> = [
  ["sage", "krem"], ["sage", "coklat"], ["navy", "putih"], ["maroon", "krem"], ["pink", "abu"],
  ["biru", "putih"], ["hijau", "krem"], ["kuning", "navy"], ["oranye", "navy"], ["ungu", "abu"],
  ["merah", "hitam"], ["maroon", "pink"], ["sage", "putih"],
];

export function colorScore(a: readonly string[], b: readonly string[]): number {
  const ca = (a[0] ?? "multi") as Color;
  const cb = (b[0] ?? "multi") as Color;
  if (ca === cb) return NEUTRALS.has(ca) ? 0.8 : 0.55; // monokrom netral aman; warna sama mencolok
  if (NEUTRALS.has(ca) && NEUTRALS.has(cb)) return 0.85;
  if (NEUTRALS.has(ca) || NEUTRALS.has(cb)) return 0.9;
  if (HARMONY.some(([x, y]) => (x === ca && y === cb) || (x === cb && y === ca))) return 0.95;
  if (ca === "multi" || cb === "multi") return 0.6;
  return 0.35;
}

function cosine(a: number[] | null, b: number[] | null): number {
  if (!a || !b || a.length !== b.length) return 0.5;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  return na && nb ? (dot / Math.sqrt(na * nb) + 1) / 2 : 0.5;
}

function fitScore(item: ItemRow, occasion: Occasion, style: Style): number {
  let s = 0.4;
  if (item.occasions.includes(occasion)) s += 0.35;
  if (item.styles.includes(style)) s += 0.25;
  if (item.occasions.length === 0) s += 0.15; // tag kosong: netral
  return Math.min(1, s);
}

/** Slot yang perlu diisi tergantung item awal dan gaya. */
function slotsFor(anchor: ItemRow | null, style: Style): Category[] {
  const slots: Category[] = [];
  const anchorCat = anchor?.category as Category | undefined;
  const hasDress = anchorCat === "dress";
  if (style === "modest" || anchorCat === "hijab") slots.push("hijab");
  if (hasDress) {
    slots.push("dress");
  } else {
    slots.push("atasan", "bawahan");
  }
  slots.push("sepatu", "tas");
  return slots;
}

interface Candidate {
  item: ItemRow;
  owned: boolean;
}

export interface GenerateInput {
  anchorItemId?: string;
  occasion: Occasion;
  style: Style;
  wardrobeOnly: boolean;
}

export async function generateOutfits(deps: Deps, userId: string, input: GenerateInput): Promise<OutfitDTO[]> {
  let anchor: ItemRow | null = null;
  if (input.anchorItemId) {
    [anchor = null] = await getItemsByIds(deps, userId, [input.anchorItemId]);
    if (!anchor) throw notFound("Item awal");
  }
  const slots = slotsFor(anchor, input.style);

  const wardrobe = await deps.db
    .select()
    .from(items)
    .where(and(eq(items.ownerId, userId), eq(items.source, "wardrobe"), eq(items.status, "ready")));
  const catalog = input.wardrobeOnly
    ? []
    : await deps.db
        .select()
        .from(items)
        .where(and(isNull(items.ownerId), eq(items.source, "catalog"), eq(items.active, true), eq(items.status, "ready")));

  const pool: Candidate[] = [
    ...wardrobe.map((item) => ({ item, owned: true })),
    ...catalog.map((item) => ({ item, owned: false })),
  ];

  // Peringkat kandidat per slot
  const ranked = new Map<Category, Array<{ c: Candidate; score: number }>>();
  for (const slot of slots) {
    if (anchor && anchor.category === slot) continue;
    const list = pool
      .filter((c) => c.item.category === slot && c.item.id !== anchor?.id)
      .map((c) => {
        const fit = fitScore(c.item, input.occasion, input.style);
        const color = anchor ? colorScore(anchor.colors, c.item.colors) : 0.75;
        const sim = anchor ? cosine(anchor.embedding, c.item.embedding) : 0.5;
        // barang di lemari sedikit diutamakan: "beli hanya yang kurang"
        const ownedBonus = c.owned ? 0.08 : 0;
        return { c, score: fit * 0.45 + color * 0.35 + sim * 0.12 + ownedBonus };
      })
      .sort((a, b) => b.score - a.score);
    ranked.set(slot, list);
  }

  const required = slots.filter((s) => s !== "tas" && s !== "hijab" && !(anchor && anchor.category === s));
  const missingRequired = required.filter((s) => (ranked.get(s)?.length ?? 0) === 0);
  if (missingRequired.length) {
    throw new AppError(
      "VALIDATION",
      input.wardrobeOnly
        ? `Lemarimu belum punya ${missingRequired.join(", ")} untuk dipadukan. Matikan "Lemariku saja" untuk memakai katalog.`
        : `Belum ada ${missingRequired.join(", ")} yang cocok di katalog.`,
    );
  }

  // Tiga variasi: kombinasi kandidat terbaik & kedua per slot (v dibaca sebagai bit per slot)
  const results: OutfitDTO[] = [];
  const seen = new Set<string>();
  const fillable = slots.filter((s) => (ranked.get(s)?.length ?? 0) > 0);
  const maxVariants = Math.min(64, 2 ** fillable.length);
  for (let v = 0; v < maxVariants && results.length < 3; v++) {
    const chosen: Candidate[] = anchor ? [{ item: anchor, owned: anchor.ownerId === userId }] : [];
    let total = 0;
    let n = 0;
    for (const [bit, slot] of fillable.entries()) {
      const list = ranked.get(slot)!;
      const pick = list[Math.min((v >> bit) & 1, list.length - 1)]!;
      chosen.push(pick.c);
      total += pick.score;
      n++;
    }
    const ids = chosen.map((c) => c.item.id);
    const sig = [...ids].sort().join(",");
    if (seen.has(sig)) continue;
    seen.add(sig);

    const avg = n ? total / n : 0.7;
    const score = Math.max(50, Math.min(99, Math.round(avg * 100 + 5)));
    const missing = chosen.filter((c) => !c.owned);
    const outfitRows = chosen.map((c) => c.item);
    const title = `${STYLE_LABEL[input.style]} ${OCCASION_LABEL[input.occasion].toLowerCase()}`;
    const id = newId("out");
    await deps.db.insert(outfits).values({
      id,
      userId,
      title,
      occasion: input.occasion,
      style: input.style,
      score,
      itemIds: ids,
      anchorItemId: anchor?.id ?? null,
      createdAt: deps.now(),
    });
    results.push({
      id,
      title,
      occasion: input.occasion,
      style: input.style,
      score,
      items: await toItemDTOs(deps, outfitRows),
      missingItemIds: missing.map((m) => m.item.id),
      totalMissingPriceIdr: missing.reduce((s, m) => s + (m.item.priceIdr ?? 0), 0),
    });
  }
  return results.sort((a, b) => b.score - a.score);
}
