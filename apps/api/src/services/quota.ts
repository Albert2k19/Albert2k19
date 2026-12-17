/**
 * Penegakan kuota Gratis vs Moodis+ (slide 17). Penghitung harian memakai tanggal WIB.
 * Konsumsi kuota dilakukan secara atomik dengan upsert bersyarat.
 */
import { and, count, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  PLAN_LIMITS,
  jakartaDateKey,
  jakartaMonthKey,
  type Plan,
  type QuotaStatusDTO,
} from "@moodis/shared";
import { items, profiles, tryons, usageCounters } from "../db/schema";
import { AppError } from "../lib/errors";
import type { DB } from "../db/client";
import type { Deps } from "../deps";
import { effectivePlan, type Profile } from "./profile";

export const COUNTER = {
  scanOutfit: "scan_outfit",
  stylist: "stylist",
  wardrobeUploads: "wardrobe_uploads",
  galleryScan: "gallery_scan",
  tryon: "tryon",
  tryonDaily: "tryon_daily",
} as const;

type Executor = Pick<DB, "select" | "insert" | "update">;

export async function getCounter(db: Executor, userId: string, key: string, period: string): Promise<number> {
  const rows = await db
    .select({ count: usageCounters.count })
    .from(usageCounters)
    .where(and(eq(usageCounters.userId, userId), eq(usageCounters.key, key), eq(usageCounters.period, period)));
  return rows[0]?.count ?? 0;
}

/**
 * Tambah penghitung jika belum melewati batas. Mengembalikan false jika batas tercapai.
 * limit null = tanpa batas.
 */
export async function consume(
  db: Executor,
  userId: string,
  key: string,
  period: string,
  limit: number | null,
  amount = 1,
): Promise<boolean> {
  if (limit !== null && amount > limit) return false;
  const rows = await db
    .insert(usageCounters)
    .values({ userId, key, period, count: amount })
    .onConflictDoUpdate({
      target: [usageCounters.userId, usageCounters.key, usageCounters.period],
      set: { count: sql`${usageCounters.count} + ${amount}` },
      setWhere: limit === null ? undefined : sql`${usageCounters.count} + ${amount} <= ${limit}`,
    })
    .returning({ count: usageCounters.count });
  return rows.length > 0;
}

export function tryonPeriodKey(plan: Plan, now: Date): string {
  return PLAN_LIMITS[plan].tryonPeriod === "month" ? jakartaMonthKey(now) : "lifetime";
}

export async function wardrobeCount(db: DB, userId: string): Promise<number> {
  const rows = await db
    .select({ n: count() })
    .from(items)
    .where(and(eq(items.ownerId, userId), eq(items.source, "wardrobe")));
  return rows[0]?.n ?? 0;
}

/** Try-on avatar sendiri yang sedang diproses (dicadangkan dari kuota). */
async function inflightTryons(db: DB, userId: string): Promise<number> {
  const rows = await db
    .select({ n: count() })
    .from(tryons)
    .where(
      and(
        eq(tryons.userId, userId),
        eq(tryons.avatar, "self"),
        inArray(tryons.status, ["queued", "processing"]),
        isNull(tryons.retryOf),
      ),
    );
  return rows[0]?.n ?? 0;
}

export async function tryonRemaining(deps: Deps, profile: Profile): Promise<{
  plan: Plan;
  used: number;
  limit: number;
  bonus: number;
  remaining: number;
  usedToday: number;
  dailyLimit: number | null;
  inflight: number;
}> {
  const now = deps.now();
  const plan = effectivePlan(profile, now);
  const limits = PLAN_LIMITS[plan];
  const used = await getCounter(deps.db, profile.userId, COUNTER.tryon, tryonPeriodKey(plan, now));
  const usedToday = await getCounter(deps.db, profile.userId, COUNTER.tryonDaily, jakartaDateKey(now));
  const inflight = await inflightTryons(deps.db, profile.userId);
  const remaining = Math.max(0, limits.tryonPerPeriod - used) + profile.bonusTryons;
  return { plan, used, limit: limits.tryonPerPeriod, bonus: profile.bonusTryons, remaining, usedToday, dailyLimit: limits.tryonDaily, inflight };
}

/** Dipanggil sebelum try-on dimasukkan antrean. */
export async function assertTryonAvailable(deps: Deps, profile: Profile) {
  const s = await tryonRemaining(deps, profile);
  if (s.remaining - s.inflight <= 0) {
    throw new AppError(
      "QUOTA_EXCEEDED",
      s.plan === "free"
        ? "Jatah try-on gratis sudah habis. Berlangganan Moodis+ atau beli paket +40 try-on."
        : "Jatah try-on bulan ini sudah habis. Beli paket +40 try-on untuk lanjut.",
    );
  }
  if (s.dailyLimit !== null && s.usedToday + s.inflight >= s.dailyLimit) {
    throw new AppError("QUOTA_EXCEEDED", `Batas ${s.dailyLimit} try-on per hari tercapai. Coba lagi besok.`);
  }
}

/**
 * Potong kuota saat try-on berhasil (slide 13 langkah 4).
 * Pakai kuota periode dulu, lalu saldo bonus.
 */
export async function chargeTryon(deps: Deps, userId: string): Promise<"period" | "bonus"> {
  return deps.db.transaction(async (tx) => {
    const p = await tx.query.profiles.findFirst({ where: eq(profiles.userId, userId) });
    if (!p) throw new AppError("NOT_FOUND", "Profil tidak ditemukan");
    const now = deps.now();
    const plan = effectivePlan(p, now);
    await consume(tx, userId, COUNTER.tryonDaily, jakartaDateKey(now), null);
    if (await consume(tx, userId, COUNTER.tryon, tryonPeriodKey(plan, now), PLAN_LIMITS[plan].tryonPerPeriod)) {
      return "period";
    }
    await tx
      .update(profiles)
      .set({ bonusTryons: sql`greatest(${profiles.bonusTryons} - 1, 0)`, updatedAt: now })
      .where(eq(profiles.userId, userId));
    return "bonus";
  });
}

export async function consumeDaily(
  deps: Deps,
  profile: Profile,
  key: typeof COUNTER.scanOutfit | typeof COUNTER.stylist,
) {
  const plan = effectivePlan(profile, deps.now());
  const limit = key === COUNTER.scanOutfit ? PLAN_LIMITS[plan].scanOutfitDaily : PLAN_LIMITS[plan].stylistDaily;
  const ok = await consume(deps.db, profile.userId, key, jakartaDateKey(deps.now()), limit);
  if (!ok) {
    const what = key === COUNTER.scanOutfit ? "scan dan buat outfit" : "pesan AI stylist";
    throw new AppError(
      "QUOTA_EXCEEDED",
      plan === "free"
        ? `Batas ${limit} ${what} per hari tercapai. Moodis+ memberi jatah lebih banyak.`
        : `Batas ${limit} ${what} per hari tercapai. Coba lagi besok.`,
    );
  }
}

/** Cek sebelum menambah `n` item ke lemari. */
export async function assertWardrobeCapacity(deps: Deps, profile: Profile, n: number) {
  const plan = effectivePlan(profile, deps.now());
  const limits = PLAN_LIMITS[plan];
  if (limits.wardrobeItems !== null) {
    const current = await wardrobeCount(deps.db, profile.userId);
    if (current + n > limits.wardrobeItems) {
      throw new AppError(
        "QUOTA_EXCEEDED",
        `Lemari gratis maksimal ${limits.wardrobeItems} item (sekarang ${current}). Moodis+ membuat lemari tanpa batas.`,
      );
    }
  }
  if (limits.wardrobeUploadsDaily !== null) {
    const ok = await consume(deps.db, profile.userId, COUNTER.wardrobeUploads, jakartaDateKey(deps.now()), limits.wardrobeUploadsDaily, n);
    if (!ok) throw new AppError("QUOTA_EXCEEDED", `Batas ${limits.wardrobeUploadsDaily} upload per hari tercapai.`);
  }
}

export async function consumeGalleryScan(deps: Deps, profile: Profile, photos: number) {
  const plan = effectivePlan(profile, deps.now());
  const limits = PLAN_LIMITS[plan];
  if (photos > limits.galleryPhotosPerScan) {
    throw new AppError("VALIDATION", `Maksimal ${limits.galleryPhotosPerScan} foto per pindai.`);
  }
  const ok = await consume(deps.db, profile.userId, COUNTER.galleryScan, "lifetime", limits.galleryScans);
  if (!ok) {
    throw new AppError("PLAN_REQUIRED", "Pindai galeri gratis hanya sekali. Moodis+ bisa memindai kapan saja.");
  }
}

export async function quotaStatus(deps: Deps, profile: Profile): Promise<QuotaStatusDTO> {
  const now = deps.now();
  const plan = effectivePlan(profile, now);
  const limits = PLAN_LIMITS[plan];
  const day = jakartaDateKey(now);
  const t = await tryonRemaining(deps, profile);
  return {
    plan,
    tryon: { used: t.used, limit: t.limit, bonus: t.bonus, remaining: t.remaining, period: limits.tryonPeriod },
    tryonToday: { used: t.usedToday, limit: limits.tryonDaily },
    scanOutfitToday: { used: await getCounter(deps.db, profile.userId, COUNTER.scanOutfit, day), limit: limits.scanOutfitDaily },
    stylistToday: { used: await getCounter(deps.db, profile.userId, COUNTER.stylist, day), limit: limits.stylistDaily },
    wardrobe: { count: await wardrobeCount(deps.db, profile.userId), limit: limits.wardrobeItems },
    galleryScans: {
      used: await getCounter(deps.db, profile.userId, COUNTER.galleryScan, "lifetime"),
      limit: limits.galleryScans,
      photosPerScan: limits.galleryPhotosPerScan,
    },
  };
}
