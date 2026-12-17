/**
 * Program undang teman (slide 18): kode pribadi, bonus 10 try-on untuk teman,
 * komisi Rp15.000 saat tagihan pertama teman berhasil, cair minimal Rp50.000.
 * Anti-kecurangan: satu perangkat satu akun, tidak bisa mengundang diri sendiri, batas komisi harian.
 */
import { and, count, eq, gte, inArray, sql, sum } from "drizzle-orm";
import { REFERRAL, type ReferralDTO } from "@moodis/shared";
import { payouts, profiles, referrals } from "../db/schema";
import { newId } from "../lib/ids";
import { AppError } from "../lib/errors";
import type { Deps } from "../deps";
import { ensureProfile } from "./profile";

/** Kode hanya bisa dimasukkan dalam 7 hari pertama setelah mendaftar. */
export const REDEEM_WINDOW_DAYS = 7;

async function balances(deps: Deps, userId: string) {
  const earned = await deps.db
    .select({ total: sum(referrals.commissionIdr) })
    .from(referrals)
    .where(and(eq(referrals.referrerId, userId), eq(referrals.commissionStatus, "available")));
  const paidOut = await deps.db
    .select({ total: sum(payouts.amountIdr) })
    .from(payouts)
    .where(and(eq(payouts.userId, userId), inArray(payouts.status, ["requested", "paid"])));
  const pending = await deps.db
    .select({ total: sum(payouts.amountIdr) })
    .from(payouts)
    .where(and(eq(payouts.userId, userId), eq(payouts.status, "requested")));
  const balance = Number(earned[0]?.total ?? 0) - Number(paidOut[0]?.total ?? 0);
  return { balance: Math.max(0, balance), pending: Number(pending[0]?.total ?? 0) };
}

export async function getReferral(deps: Deps, userId: string): Promise<ReferralDTO> {
  const profile = await ensureProfile(deps, userId);
  const invited = await deps.db.select({ n: count() }).from(referrals).where(eq(referrals.referrerId, userId));
  const subscribed = await deps.db
    .select({ n: count() })
    .from(referrals)
    .where(and(eq(referrals.referrerId, userId), eq(referrals.status, "subscribed")));
  const b = await balances(deps, userId);
  return {
    code: profile.referralCode,
    balanceIdr: b.balance,
    pendingIdr: b.pending,
    invitedCount: invited[0]?.n ?? 0,
    subscribedCount: subscribed[0]?.n ?? 0,
    canPayout: b.balance >= REFERRAL.minPayoutIdr,
    minPayoutIdr: REFERRAL.minPayoutIdr,
    redeemedCode: profile.redeemedCode,
  };
}

/** Daftarkan perangkat (satu perangkat satu akun). */
export async function bindDevice(deps: Deps, userId: string, deviceId: string, pushToken?: string) {
  const profile = await ensureProfile(deps, userId);
  const holder = await deps.db.query.profiles.findFirst({ where: eq(profiles.deviceId, deviceId) });
  const set: Partial<typeof profiles.$inferInsert> = { updatedAt: deps.now() };
  if (pushToken) set.pushToken = pushToken;
  if (!profile.deviceId && !holder) set.deviceId = deviceId;
  await deps.db.update(profiles).set(set).where(eq(profiles.userId, userId));
  return { bound: holder ? holder.userId === userId : true };
}

export async function redeemCode(deps: Deps, userId: string, code: string, deviceId: string) {
  const profile = await ensureProfile(deps, userId);
  if (profile.redeemedCode) throw new AppError("CONFLICT", "Kamu sudah memakai kode undangan.");
  const ageMs = deps.now().getTime() - profile.createdAt.getTime();
  if (ageMs > REDEEM_WINDOW_DAYS * 86_400_000) {
    throw new AppError("FORBIDDEN", "Kode undangan hanya bisa dipakai saat baru mendaftar.");
  }
  const referrer = await deps.db.query.profiles.findFirst({ where: eq(profiles.referralCode, code) });
  if (!referrer) throw new AppError("NOT_FOUND", "Kode undangan tidak ditemukan.");
  if (referrer.userId === userId) throw new AppError("FORBIDDEN", "Tidak bisa memakai kode sendiri.");

  // Satu perangkat satu akun: perangkat ini tidak boleh sudah dipakai akun lain
  const holder = await deps.db.query.profiles.findFirst({ where: eq(profiles.deviceId, deviceId) });
  if (holder && holder.userId !== userId) {
    throw new AppError("FORBIDDEN", "Perangkat ini sudah terdaftar dengan akun lain.");
  }
  if (referrer.deviceId && referrer.deviceId === deviceId) {
    throw new AppError("FORBIDDEN", "Tidak bisa mengundang diri sendiri.");
  }
  const deviceUsed = await deps.db.query.referrals.findFirst({ where: eq(referrals.deviceId, deviceId) });
  if (deviceUsed) throw new AppError("FORBIDDEN", "Perangkat ini sudah pernah memakai kode undangan.");

  await deps.db.transaction(async (tx) => {
    await tx.insert(referrals).values({
      id: newId("ref"),
      referrerId: referrer.userId,
      inviteeId: userId,
      code,
      deviceId,
      createdAt: deps.now(),
    });
    await tx
      .update(profiles)
      .set({
        redeemedCode: code,
        referredBy: referrer.userId,
        deviceId,
        bonusTryons: sql`${profiles.bonusTryons} + ${REFERRAL.inviteeBonusTryons}`,
        updatedAt: deps.now(),
      })
      .where(eq(profiles.userId, userId));
  });
  return { bonusTryons: REFERRAL.inviteeBonusTryons };
}

/** Dipanggil saat tagihan pertama Moodis+ teman berhasil (dikonfirmasi RevenueCat). */
export async function onFirstBilling(deps: Deps, inviteeId: string) {
  const ref = await deps.db.query.referrals.findFirst({ where: eq(referrals.inviteeId, inviteeId) });
  if (!ref || ref.status === "subscribed") return;
  const since = new Date(deps.now().getTime() - 86_400_000);
  const today = await deps.db
    .select({ n: count() })
    .from(referrals)
    .where(and(eq(referrals.referrerId, ref.referrerId), eq(referrals.commissionStatus, "available"), gte(referrals.subscribedAt, since)));
  const capped = (today[0]?.n ?? 0) >= REFERRAL.dailyCommissionCap;
  await deps.db
    .update(referrals)
    .set({
      status: "subscribed",
      subscribedAt: deps.now(),
      commissionIdr: capped ? 0 : REFERRAL.commissionIdr,
      commissionStatus: capped ? "capped" : "available",
    })
    .where(eq(referrals.id, ref.id));
}

export async function requestPayout(deps: Deps, userId: string, ewallet: string, accountNumber: string) {
  const b = await balances(deps, userId);
  if (b.balance < REFERRAL.minPayoutIdr) {
    throw new AppError("FORBIDDEN", `Saldo minimal Rp${REFERRAL.minPayoutIdr.toLocaleString("id-ID")} untuk dicairkan.`);
  }
  const id = newId("pay");
  await deps.db.insert(payouts).values({ id, userId, amountIdr: b.balance, ewallet, accountNumber, createdAt: deps.now() });
  return { id, amountIdr: b.balance };
}
