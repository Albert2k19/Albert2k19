import { Hono } from "hono";
import { eq } from "drizzle-orm";
import type { AppEnv } from "../app";
import { affiliateClicks, items } from "../db/schema";
import { safeEqual } from "../lib/crypto";
import { newId } from "../lib/ids";
import { AppError } from "../lib/errors";
import { handleRevenueCatEvent, type RevenueCatEvent } from "../services/subscription";

export const publicRoutes = new Hono<AppEnv>();

/** Media bertanda tangan (foto pengguna, cutout, hasil try-on). */
publicRoutes.get("/media/*", async (c) => {
  const deps = c.get("deps");
  const key = decodeURIComponent(c.req.path.slice("/media/".length));
  if (!key || key.includes("..")) throw new AppError("NOT_FOUND", "Media tidak ditemukan");
  const ok = await deps.media.verify(key, c.req.query("e"), c.req.query("s"));
  if (!ok) throw new AppError("FORBIDDEN", "Link media tidak valid atau kedaluwarsa");
  const blob = await deps.blob.get(key);
  if (!blob) throw new AppError("NOT_FOUND", "Media tidak ditemukan");
  return new Response(blob.bytes as BodyInit, {
    headers: {
      "content-type": blob.mime,
      "cache-control": key.startsWith("u/") ? "private, max-age=86400" : "public, max-age=604800",
      "x-content-type-options": "nosniff",
      // SVG tidak boleh menjalankan skrip
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
});

/**
 * Redirect affiliate (go.moodis.id/:itemId): setiap klik dicatat,
 * lalu diarahkan ke link affiliate resmi. Cookie Shopee 7 hari diperbarui di setiap kunjungan.
 */
publicRoutes.get("/go/:itemId", async (c) => {
  const deps = c.get("deps");
  const itemId = c.req.param("itemId");
  const item = await deps.db.query.items.findFirst({ where: eq(items.id, itemId) });
  if (!item || item.source !== "catalog" || !item.affiliateUrl) {
    return c.redirect("https://moodis.id", 302);
  }
  await deps.db.insert(affiliateClicks).values({
    id: newId("clk"),
    itemId,
    userRef: c.req.query("r")?.slice(0, 64) ?? null,
    placement: c.req.query("p")?.slice(0, 32) ?? null,
    userAgent: c.req.header("user-agent")?.slice(0, 200) ?? null,
    createdAt: deps.now(),
  });
  return c.redirect(item.affiliateUrl, 302);
});

/** Webhook RevenueCat — header Authorization harus sama dengan rahasia yang diatur di dashboard. */
publicRoutes.post("/webhooks/revenuecat", async (c) => {
  const deps = c.get("deps");
  const expected = deps.config.revenueCatWebhookAuth;
  const got = c.req.header("authorization") ?? "";
  if (!expected || !safeEqual(got, expected)) throw new AppError("UNAUTHORIZED", "Webhook tidak sah");
  const body = (await c.req.json()) as { event?: RevenueCatEvent };
  if (!body.event?.id || !body.event.type || !body.event.app_user_id) {
    throw new AppError("VALIDATION", "Event tidak lengkap");
  }
  const result = await handleRevenueCatEvent(deps, body.event);
  return c.json({ result });
});
