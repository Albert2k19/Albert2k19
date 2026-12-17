/** Planner mingguan (slide 10): outfit per hari berdasarkan acara dan cuaca. */
import { and, eq, inArray } from "drizzle-orm";
import { PLANNER_UNLOCK_ITEMS, isOccasion, weekKeys, type Occasion, type PlannerDayDTO } from "@moodis/shared";
import { plannerEntries } from "../db/schema";
import { newId } from "../lib/ids";
import { AppError, notFound } from "../lib/errors";
import type { Deps } from "../deps";
import { getItemsByIds, toItemDTOs } from "./items";
import { generateOutfits } from "./outfits";
import { effectivePlan, ensureProfile } from "./profile";
import { COUNTER, consumeDaily, wardrobeCount } from "./quota";

async function assertUnlocked(deps: Deps, userId: string) {
  const n = await wardrobeCount(deps.db, userId);
  if (n < PLANNER_UNLOCK_ITEMS) {
    throw new AppError("FORBIDDEN", `Planner terbuka setelah lemari berisi ${PLANNER_UNLOCK_ITEMS} item (sekarang ${n}).`);
  }
}

export async function getWeek(deps: Deps, userId: string): Promise<PlannerDayDTO[]> {
  await assertUnlocked(deps, userId);
  const profile = await ensureProfile(deps, userId);
  const dates = weekKeys(deps.now());
  const rows = await deps.db
    .select()
    .from(plannerEntries)
    .where(and(eq(plannerEntries.userId, userId), inArray(plannerEntries.date, dates)));
  // Cuaca termasuk fitur penuh Moodis+; paket gratis = planner dasar
  const weather = effectivePlan(profile, deps.now()) === "plus" ? await deps.weather.daily(profile.lat, profile.lon, dates) : new Map();
  const byDate = new Map(rows.map((r) => [r.date, r]));
  return Promise.all(
    dates.map(async (date) => {
      const r = byDate.get(date);
      if (!r) return { date, entry: null };
      const w = weather.get(date);
      return {
        date,
        entry: {
          id: r.id,
          title: r.title,
          occasion: (isOccasion(r.occasion) ? r.occasion : "kasual") as Occasion,
          note: r.note,
          weather: w ? { tempC: w.tempC, summary: w.summary, rainy: w.rainy } : r.weather ?? null,
          items: await toItemDTOs(deps, await getItemsByIds(deps, userId, r.itemIds)),
        },
      };
    }),
  );
}

export async function upsertEntry(
  deps: Deps,
  userId: string,
  input: { date: string; title: string; occasion: Occasion; note?: string; itemIds?: string[] },
) {
  await assertUnlocked(deps, userId);
  const itemIds = input.itemIds ? (await getItemsByIds(deps, userId, input.itemIds)).map((r) => r.id) : [];
  await deps.db
    .insert(plannerEntries)
    .values({ id: newId("pln"), userId, date: input.date, title: input.title, occasion: input.occasion, note: input.note ?? null, itemIds, createdAt: deps.now() })
    .onConflictDoUpdate({
      target: [plannerEntries.userId, plannerEntries.date],
      set: { title: input.title, occasion: input.occasion, note: input.note ?? null, ...(input.itemIds ? { itemIds } : {}) },
    });
}

export async function deleteEntry(deps: Deps, userId: string, date: string) {
  await deps.db.delete(plannerEntries).where(and(eq(plannerEntries.userId, userId), eq(plannerEntries.date, date)));
}

/** "Buatkan outfit" untuk satu hari: dari lemari, sesuai acara (dan cuaca untuk Moodis+). */
export async function suggestForDay(deps: Deps, userId: string, date: string) {
  await assertUnlocked(deps, userId);
  const entry = await deps.db.query.plannerEntries.findFirst({
    where: and(eq(plannerEntries.userId, userId), eq(plannerEntries.date, date)),
  });
  if (!entry) throw notFound("Rencana");
  const profile = await ensureProfile(deps, userId);
  await consumeDaily(deps, profile, COUNTER.scanOutfit);
  const occasion = (isOccasion(entry.occasion) ? entry.occasion : "kasual") as Occasion;
  const style = occasion === "kondangan" || occasion === "lebaran" ? "klasik" : occasion === "ngantor" ? "minimalis" : "kasual";
  const [best] = await generateOutfits(deps, userId, { occasion, style, wardrobeOnly: true });
  if (!best) throw new AppError("VALIDATION", "Belum bisa menyusun outfit dari lemarimu.");
  let ids = best.items.map((i) => i.id);
  // Hujan → tambahkan outer dari lemari bila ada
  if (effectivePlan(profile, deps.now()) === "plus") {
    const w = (await deps.weather.daily(profile.lat, profile.lon, [date])).get(date);
    if (w?.rainy) {
      const outers = await deps.db.query.items.findMany({ where: (t, { and: a, eq: e }) => a(e(t.ownerId, userId), e(t.category, "outer"), e(t.status, "ready")), limit: 1 });
      if (outers[0]) ids = [...ids, outers[0].id];
    }
    if (w) await deps.db.update(plannerEntries).set({ weather: { tempC: w.tempC, summary: w.summary, rainy: w.rainy } }).where(eq(plannerEntries.id, entry.id));
  }
  await deps.db.update(plannerEntries).set({ itemIds: ids }).where(eq(plannerEntries.id, entry.id));
}
