/** Inspo lokal (slide 8): kartu outfit kurasi untuk kondangan, ngantor, kampus, modest, batik modern. */
import { and, asc, eq, inArray } from "drizzle-orm";
import { isOccasion, isStyle, type InspoCardDTO, type Occasion } from "@moodis/shared";
import { inspoCards, items, savedInspo } from "../db/schema";
import { notFound } from "../lib/errors";
import type { Deps } from "../deps";
import { toItemDTOs, type ItemRow } from "./items";

type CardRow = typeof inspoCards.$inferSelect;

async function toCards(deps: Deps, rows: CardRow[]): Promise<InspoCardDTO[]> {
  const allIds = [...new Set(rows.flatMap((r) => r.itemIds))];
  const itemRows = allIds.length ? await deps.db.select().from(items).where(and(inArray(items.id, allIds), eq(items.active, true))) : [];
  const byId = new Map(itemRows.map((r) => [r.id, r]));
  return Promise.all(
    rows.map(async (r) => {
      const its = r.itemIds.map((id) => byId.get(id)).filter((x): x is ItemRow => Boolean(x));
      const prices = its.map((i) => i.priceIdr).filter((p): p is number => typeof p === "number");
      return {
        id: r.id,
        title: r.title,
        occasion: isOccasion(r.occasion) ? r.occasion : "kasual",
        style: isStyle(r.style) ? r.style : "kasual",
        coverUrl: await deps.media.url(r.coverKey),
        items: await toItemDTOs(deps, its),
        itemCount: its.length,
        minPriceIdr: prices.length ? Math.min(...prices) : 0,
      };
    }),
  );
}

export async function listInspo(deps: Deps, occasion?: Occasion): Promise<InspoCardDTO[]> {
  const rows = await deps.db
    .select()
    .from(inspoCards)
    .where(and(eq(inspoCards.active, true), occasion ? eq(inspoCards.occasion, occasion) : undefined))
    .orderBy(asc(inspoCards.sort));
  return toCards(deps, rows);
}

export async function listSaved(deps: Deps, userId: string): Promise<InspoCardDTO[]> {
  const saved = await deps.db.select({ cardId: savedInspo.cardId }).from(savedInspo).where(eq(savedInspo.userId, userId));
  if (!saved.length) return [];
  const rows = await deps.db.select().from(inspoCards).where(inArray(inspoCards.id, saved.map((s) => s.cardId)));
  return toCards(deps, rows);
}

export async function toggleSave(deps: Deps, userId: string, cardId: string): Promise<boolean> {
  const card = await deps.db.query.inspoCards.findFirst({ where: eq(inspoCards.id, cardId) });
  if (!card) throw notFound("Inspo");
  const existing = await deps.db.query.savedInspo.findFirst({ where: and(eq(savedInspo.userId, userId), eq(savedInspo.cardId, cardId)) });
  if (existing) {
    await deps.db.delete(savedInspo).where(and(eq(savedInspo.userId, userId), eq(savedInspo.cardId, cardId)));
    return false;
  }
  await deps.db.insert(savedInspo).values({ userId, cardId, createdAt: deps.now() });
  return true;
}

export async function savedIds(deps: Deps, userId: string): Promise<string[]> {
  const rows = await deps.db.select({ cardId: savedInspo.cardId }).from(savedInspo).where(eq(savedInspo.userId, userId));
  return rows.map((r) => r.cardId);
}
