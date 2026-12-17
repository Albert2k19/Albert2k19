/** Onboarding avatar: satu foto → satu avatar kanonik (slide 8). */
import { eq, sql } from "drizzle-orm";
import { profiles } from "../db/schema";
import { extFor, type Blobish } from "../lib/dataurl";
import { AppError } from "../lib/errors";
import { SafetyBlockedError } from "../ai/types";
import type { Deps } from "../deps";
import { loadImage } from "./items";
import { record } from "./ledger";
import { ensureProfile, requireConsent } from "./profile";

export async function submitAvatarPhoto(deps: Deps, userId: string, photo: Blobish) {
  const profile = await ensureProfile(deps, userId);
  requireConsent(profile);
  if (profile.avatarStatus === "processing") {
    throw new AppError("CONFLICT", "Avatar sedang dibuat. Tunggu sebentar ya.");
  }
  const key = `u/${userId}/avatar/source-${deps.now().getTime()}.${extFor(photo.mime)}`;
  await deps.blob.put(key, photo.bytes, photo.mime);
  if (profile.avatarSourceKey) await deps.blob.delete([profile.avatarSourceKey]);
  await deps.db
    .update(profiles)
    .set({ avatarSourceKey: key, avatarStatus: "processing", updatedAt: deps.now() })
    .where(eq(profiles.userId, userId));
  await deps.jobs.enqueue({ type: "create_avatar", userId });
}

export async function runCreateAvatar(deps: Deps, userId: string) {
  const profile = await ensureProfile(deps, userId);
  if (!profile.avatarSourceKey) return;
  try {
    const photo = await loadImage(deps, profile.avatarSourceKey);
    let out;
    try {
      out = await deps.ai.generator.avatar(photo);
    } catch (e) {
      if (!(e instanceof SafetyBlockedError)) throw e;
      out = await deps.ai.fallbackGenerator.avatar(photo);
    }
    await record(deps, { userId, task: "avatar", provider: out.provider, model: out.model, costUsd: out.costUsd, ok: true });
    const version = profile.avatarVersion + 1;
    const key = `u/${userId}/avatar/v${version}.${extFor(out.value.mime)}`;
    await deps.blob.put(key, out.value.bytes, out.value.mime);
    const old = profile.avatarKey;
    await deps.db
      .update(profiles)
      .set({ avatarKey: key, avatarStatus: "ready", avatarVersion: sql`${profiles.avatarVersion} + 1`, updatedAt: deps.now() })
      .where(eq(profiles.userId, userId));
    if (old) await deps.blob.delete([old]);
    if (profile.pushToken) {
      await deps.notifier.send({ to: profile.pushToken, title: "Avatar kamu siap", body: "Sekarang kamu bisa mencoba outfit di avatarmu sendiri.", data: { url: "/" } });
    }
  } catch (e) {
    console.error("[avatar] gagal", userId, e);
    await record(deps, { userId, task: "avatar", provider: "unknown", model: "unknown", costUsd: 0, ok: false, meta: { error: String(e).slice(0, 300) } });
    await deps.db.update(profiles).set({ avatarStatus: "failed", updatedAt: deps.now() }).where(eq(profiles.userId, userId));
  }
}

/** Hapus avatar dan foto sumber (kendali di tangan pengguna, slide 15). */
export async function deleteAvatar(deps: Deps, userId: string) {
  const profile = await ensureProfile(deps, userId);
  await deps.blob.delete([profile.avatarKey, profile.avatarSourceKey].filter((k): k is string => Boolean(k)));
  await deps.db
    .update(profiles)
    .set({ avatarKey: null, avatarSourceKey: null, avatarStatus: "none", updatedAt: deps.now() })
    .where(eq(profiles.userId, userId));
}
