import type { ItemDTO } from "@moodis/shared";

/** Satu item per kategori untuk try-on (try-on menolak dua item sejenis). */
export function dedupeByCategory(card: { items: Pick<ItemDTO, "id" | "category">[] }): string[] {
  const seen = new Set<string>();
  return card.items.filter((i) => (seen.has(i.category) ? false : (seen.add(i.category), true))).map((i) => i.id);
}
