import { eq } from "drizzle-orm";
import type { Plan } from "@moodis/shared";
import { profiles, user } from "../db/schema";
import { newReferralCode } from "../lib/ids";
import { AppError } from "../lib/errors";
import type { Deps } from "../deps";

export type Profile = typeof profiles.$inferSelect;

/** Profil dibuat otomatis saat pertama kali pengguna memanggil API. */
export async function ensureProfile(deps: Deps, userId: string): Promise<Profile> {
  const existing = await deps.db.query.profiles.findFirst({ where: eq(profiles.userId, userId) });
  if (existing) return existing;
  for (let attempt = 0; attempt < 5; attempt++) {
    const rows = await deps.db
      .insert(profiles)
      .values({ userId, referralCode: newReferralCode(), createdAt: deps.now(), updatedAt: deps.now() })
      .onConflictDoNothing()
      .returning();
    if (rows[0]) return rows[0];
    const again = await deps.db.query.profiles.findFirst({ where: eq(profiles.userId, userId) });
    if (again) return again;
    // bentrok kode referral (sangat jarang) → coba kode lain
  }
  throw new AppError("INTERNAL", "Gagal membuat profil");
}

export function effectivePlan(p: Profile, now: Date): Plan {
  if (p.plan === "plus" && (!p.plusExpiresAt || p.plusExpiresAt.getTime() > now.getTime())) return "plus";
  return "free";
}

export function requireConsent(p: Profile) {
  if (!p.consentAt) {
    throw new AppError("CONSENT_REQUIRED", "Setujui pemrosesan foto terlebih dahulu");
  }
}

export async function getUser(deps: Deps, userId: string) {
  const u = await deps.db.query.user.findFirst({ where: eq(user.id, userId) });
  if (!u) throw new AppError("UNAUTHORIZED", "Akun tidak ditemukan");
  return u;
}
