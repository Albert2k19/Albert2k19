/** Kendali data di tangan pengguna (slide 15, UU PDP). */
import { and, eq } from "drizzle-orm";
import { items, profiles, scans, tryons, user } from "../db/schema";
import type { Deps } from "../deps";
import { ensureProfile } from "./profile";

/** Hapus semua foto: avatar, lemari, screenshot, hasil try-on. Akun tetap ada. */
export async function deleteAllPhotos(deps: Deps, userId: string) {
  await ensureProfile(deps, userId);
  await deps.db.delete(items).where(and(eq(items.ownerId, userId), eq(items.source, "wardrobe")));
  await deps.db.delete(tryons).where(eq(tryons.userId, userId));
  await deps.db.delete(scans).where(eq(scans.userId, userId));
  await deps.db
    .update(profiles)
    .set({ avatarKey: null, avatarSourceKey: null, avatarStatus: "none", updatedAt: deps.now() })
    .where(eq(profiles.userId, userId));
  await deps.blob.deletePrefix(`u/${userId}/`);
}

/** Hapus akun beserta seluruh datanya (cascade). */
export async function deleteAccount(deps: Deps, userId: string) {
  await deps.blob.deletePrefix(`u/${userId}/`);
  await deps.db.delete(user).where(eq(user.id, userId));
}

export async function giveConsent(deps: Deps, userId: string) {
  await ensureProfile(deps, userId);
  const now = deps.now();
  await deps.db.update(profiles).set({ consentAt: now, ageConfirmedAt: now, updatedAt: now }).where(eq(profiles.userId, userId));
}
