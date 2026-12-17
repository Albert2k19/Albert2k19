/**
 * Webhook RevenueCat: status langganan Moodis+ dan paket +40 try-on.
 * Idempoten berdasarkan ID event.
 */
import { eq, sql } from "drizzle-orm";
import { PRICING, PRODUCT_IDS } from "@moodis/shared";
import { profiles, subscriptionEvents, user } from "../db/schema";
import type { Deps } from "../deps";
import { ensureProfile } from "./profile";
import { onFirstBilling } from "./referral";

export interface RevenueCatEvent {
  id: string;
  type: string;
  app_user_id: string;
  product_id?: string;
  expiration_at_ms?: number | null;
  period_type?: string;
  is_trial_conversion?: boolean;
  environment?: string;
}

const PLUS_PRODUCTS: ReadonlySet<string> = new Set([PRODUCT_IDS.plusMonthly, PRODUCT_IDS.plusYearly]);

function isPlusProduct(productId: string | undefined): boolean {
  if (!productId) return false;
  // Google Play mengirim "productId:basePlanId"
  return PLUS_PRODUCTS.has(productId.split(":")[0]!);
}

export async function handleRevenueCatEvent(deps: Deps, event: RevenueCatEvent): Promise<"processed" | "duplicate" | "ignored"> {
  const inserted = await deps.db
    .insert(subscriptionEvents)
    .values({ id: event.id, userId: event.app_user_id, type: event.type, payload: event, createdAt: deps.now() })
    .onConflictDoNothing()
    .returning({ id: subscriptionEvents.id });
  if (!inserted.length) return "duplicate";

  const u = await deps.db.query.user.findFirst({ where: eq(user.id, event.app_user_id) });
  if (!u) return "ignored"; // pengguna anonim RevenueCat / sudah dihapus
  await ensureProfile(deps, u.id);
  const expiresAt = event.expiration_at_ms ? new Date(event.expiration_at_ms) : null;

  switch (event.type) {
    case "INITIAL_PURCHASE":
    case "RENEWAL":
    case "UNCANCELLATION":
    case "PRODUCT_CHANGE":
    case "SUBSCRIPTION_EXTENDED": {
      if (!isPlusProduct(event.product_id)) return "ignored";
      await deps.db.update(profiles).set({ plan: "plus", plusExpiresAt: expiresAt, updatedAt: deps.now() }).where(eq(profiles.userId, u.id));
      const firstPaid =
        (event.type === "INITIAL_PURCHASE" && event.period_type !== "TRIAL") ||
        (event.type === "RENEWAL" && event.is_trial_conversion === true);
      if (firstPaid) await onFirstBilling(deps, u.id);
      return "processed";
    }
    case "EXPIRATION": {
      if (!isPlusProduct(event.product_id)) return "ignored";
      await deps.db.update(profiles).set({ plan: "free", plusExpiresAt: expiresAt, updatedAt: deps.now() }).where(eq(profiles.userId, u.id));
      return "processed";
    }
    case "NON_RENEWING_PURCHASE": {
      if (event.product_id?.split(":")[0] !== PRODUCT_IDS.tryonPack) return "ignored";
      await deps.db
        .update(profiles)
        .set({ bonusTryons: sql`${profiles.bonusTryons} + ${PRICING.tryonPackAmount}`, updatedAt: deps.now() })
        .where(eq(profiles.userId, u.id));
      return "processed";
    }
    default:
      // CANCELLATION: tetap Plus sampai masa aktif habis (EXPIRATION)
      return "ignored";
  }
}
