import { Hono } from "hono";
import { z } from "zod";
import {
  CATEGORIES,
  OCCASIONS,
  PLAN_LIMITS,
  PLANNER_UNLOCK_ITEMS,
  avatarCreateSchema,
  consentSchema,
  deviceRegisterSchema,
  itemCreateSchema,
  itemUpdateSchema,
  outfitGenerateSchema,
  payoutRequestSchema,
  plannerSuggestSchema,
  plannerUpsertSchema,
  referralRedeemSchema,
  scanSchema,
  stylistMessageSchema,
  tryOnCreateSchema,
  tryOnRetrySchema,
  type MeDTO,
} from "@moodis/shared";
import { validate, type AppEnv } from "../app";
import { parseDataUrl } from "../lib/dataurl";
import { newId } from "../lib/ids";
import { AppError, notFound } from "../lib/errors";
import { deleteAccount, deleteAllPhotos, giveConsent } from "../services/account";
import { deleteAvatar, submitAvatarPhoto } from "../services/avatar";
import { listInspo, listSaved, savedIds, toggleSave } from "../services/inspo";
import {
  createWardrobeItem,
  deleteItem,
  getItemsByIds,
  listWardrobe,
  searchSimilar,
  toItemDTO,
  toItemDTOs,
  updateItemTags,
} from "../services/items";
import { generateOutfits } from "../services/outfits";
import { deleteEntry, getWeek, suggestForDay, upsertEntry } from "../services/planner";
import { effectivePlan, ensureProfile, getUser, requireConsent } from "../services/profile";
import {
  COUNTER,
  assertWardrobeCapacity,
  consume,
  consumeDaily,
  consumeGalleryScan,
  getCounter,
  quotaStatus,
  wardrobeCount,
} from "../services/quota";
import { bindDevice, getReferral, redeemCode, requestPayout } from "../services/referral";
import { getScan, scanScreenshot } from "../services/scan";
import { listMessages, sendMessage } from "../services/stylist";
import { getTryon, listTryons, requestTryon, retryTryon } from "../services/tryon";

export const v1Routes = new Hono<AppEnv>();

// Semua endpoint /v1 butuh login
v1Routes.use("*", async (c, next) => {
  const session = await c.get("auth").api.getSession({ headers: c.req.raw.headers });
  if (!session?.user) throw new AppError("UNAUTHORIZED", "Silakan masuk terlebih dahulu");
  c.set("userId", session.user.id);
  await next();
});

// ---------------------------------------------------------------- Profil

v1Routes.get("/me", async (c) => {
  const deps = c.get("deps");
  const userId = c.get("userId");
  const profile = await ensureProfile(deps, userId);
  const u = await getUser(deps, userId);
  const quota = await quotaStatus(deps, profile);
  const body: MeDTO = {
    id: u.id,
    name: u.name,
    email: u.email,
    plan: effectivePlan(profile, deps.now()),
    consentAt: profile.consentAt?.toISOString() ?? null,
    avatar: { status: profile.avatarStatus, url: profile.avatarStatus === "ready" ? await deps.media.url(profile.avatarKey) : null },
    referralCode: profile.referralCode,
    quota,
    plannerUnlocked: quota.wardrobe.count >= PLANNER_UNLOCK_ITEMS,
  };
  return c.json(body);
});

v1Routes.post("/me/consent", validate("json", consentSchema), async (c) => {
  await giveConsent(c.get("deps"), c.get("userId"));
  return c.json({ ok: true });
});

v1Routes.post("/me/device", validate("json", deviceRegisterSchema), async (c) => {
  const { deviceId, pushToken } = c.req.valid("json");
  return c.json(await bindDevice(c.get("deps"), c.get("userId"), deviceId, pushToken));
});

v1Routes.delete("/me/photos", async (c) => {
  await deleteAllPhotos(c.get("deps"), c.get("userId"));
  return c.json({ ok: true });
});

v1Routes.delete("/me", async (c) => {
  await deleteAccount(c.get("deps"), c.get("userId"));
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- Avatar

v1Routes.post("/avatar", validate("json", avatarCreateSchema), async (c) => {
  const photo = parseDataUrl(c.req.valid("json").photo);
  await submitAvatarPhoto(c.get("deps"), c.get("userId"), photo);
  return c.json({ ok: true, status: "processing" }, 202);
});

v1Routes.delete("/avatar", async (c) => {
  await deleteAvatar(c.get("deps"), c.get("userId"));
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- Lemari

const categoryQuery = z.object({ category: z.enum(CATEGORIES).optional() });

v1Routes.get("/items", validate("query", categoryQuery), async (c) => {
  const deps = c.get("deps");
  const rows = await listWardrobe(deps, c.get("userId"), c.req.valid("query").category);
  return c.json({ items: await toItemDTOs(deps, rows) });
});

v1Routes.post(
  "/items",
  validate("json", itemCreateSchema.extend({ galleryScanId: z.string().optional() })),
  async (c) => {
    const deps = c.get("deps");
    const userId = c.get("userId");
    const body = c.req.valid("json");
    const photo = parseDataUrl(body.photo);
    const profile = await ensureProfile(deps, userId);
    requireConsent(profile);
    if (body.galleryScanId) {
      // Foto dari sesi pindai galeri: dibatasi jumlah foto per pindai, bukan batas upload harian
      const session = await getCounter(deps.db, userId, "gallery_session", body.galleryScanId);
      if (session <= 0) throw new AppError("FORBIDDEN", "Sesi pindai galeri tidak valid");
      const plan = effectivePlan(profile, deps.now());
      const ok = await consume(deps.db, userId, "gallery_photos", body.galleryScanId, PLAN_LIMITS[plan].galleryPhotosPerScan);
      if (!ok) throw new AppError("QUOTA_EXCEEDED", "Batas foto untuk pindai ini tercapai");
      const limit = PLAN_LIMITS[plan].wardrobeItems;
      if (limit !== null && (await wardrobeCount(deps.db, userId)) >= limit) {
        throw new AppError("QUOTA_EXCEEDED", `Lemari gratis maksimal ${limit} item.`);
      }
    } else {
      await assertWardrobeCapacity(deps, profile, 1);
    }
    const row = await createWardrobeItem(deps, userId, photo);
    return c.json({ item: await toItemDTO(deps, row) }, 201);
  },
);

v1Routes.post("/gallery-scans", validate("json", z.object({ count: z.number().int().min(1).max(200) })), async (c) => {
  const deps = c.get("deps");
  const userId = c.get("userId");
  const profile = await ensureProfile(deps, userId);
  requireConsent(profile);
  const { count } = c.req.valid("json");
  await consumeGalleryScan(deps, profile, count);
  const scanId = newId("gsc");
  await consume(deps.db, userId, "gallery_session", scanId, null);
  return c.json({ scanId, maxPhotos: PLAN_LIMITS[effectivePlan(profile, deps.now())].galleryPhotosPerScan }, 201);
});

v1Routes.get("/items/:id", async (c) => {
  const deps = c.get("deps");
  const [row] = await getItemsByIds(deps, c.get("userId"), [c.req.param("id")]);
  if (!row) throw notFound("Item");
  return c.json({ item: await toItemDTO(deps, row) });
});

v1Routes.patch("/items/:id", validate("json", itemUpdateSchema), async (c) => {
  const deps = c.get("deps");
  const row = await updateItemTags(deps, c.get("userId"), c.req.param("id"), c.req.valid("json"));
  return c.json({ item: await toItemDTO(deps, row) });
});

v1Routes.delete("/items/:id", async (c) => {
  await deleteItem(c.get("deps"), c.get("userId"), c.req.param("id"));
  return c.json({ ok: true });
});

v1Routes.get(
  "/catalog/search",
  validate("query", z.object({ q: z.string().trim().min(1).max(100), category: z.enum(CATEGORIES).optional() })),
  async (c) => {
    const deps = c.get("deps");
    const { q, category } = c.req.valid("query");
    const emb = await deps.ai.vision.embedText(q);
    const rows = await searchSimilar(deps, { embedding: emb.value, scope: { kind: "catalog" }, category, limit: 20 });
    return c.json({ items: await toItemDTOs(deps, rows) });
  },
);

// ---------------------------------------------------------------- Inspo

v1Routes.get("/inspo", validate("query", z.object({ occasion: z.enum(OCCASIONS).optional() })), async (c) => {
  const deps = c.get("deps");
  const cards = await listInspo(deps, c.req.valid("query").occasion);
  return c.json({ cards, savedIds: await savedIds(deps, c.get("userId")) });
});

v1Routes.get("/inspo/saved", async (c) => {
  return c.json({ cards: await listSaved(c.get("deps"), c.get("userId")) });
});

v1Routes.post("/inspo/:id/save", async (c) => {
  const saved = await toggleSave(c.get("deps"), c.get("userId"), c.req.param("id"));
  return c.json({ saved });
});

// ---------------------------------------------------------------- Scan & outfit

v1Routes.post("/scan", validate("json", scanSchema), async (c) => {
  const image = parseDataUrl(c.req.valid("json").screenshot);
  return c.json(await scanScreenshot(c.get("deps"), c.get("userId"), image), 201);
});

v1Routes.get("/scan/:id", async (c) => c.json(await getScan(c.get("deps"), c.get("userId"), c.req.param("id"))));

v1Routes.post("/outfits/generate", validate("json", outfitGenerateSchema), async (c) => {
  const deps = c.get("deps");
  const userId = c.get("userId");
  const profile = await ensureProfile(deps, userId);
  // "Scan dan buat outfit" berbagi kuota harian (slide 17)
  await consumeDaily(deps, profile, COUNTER.scanOutfit);
  return c.json({ outfits: await generateOutfits(deps, userId, c.req.valid("json")) });
});

// ---------------------------------------------------------------- Try-on

v1Routes.post("/tryon", validate("json", tryOnCreateSchema), async (c) => {
  return c.json(await requestTryon(c.get("deps"), c.get("userId"), c.req.valid("json")), 202);
});

v1Routes.get("/tryon", async (c) => c.json({ tryons: await listTryons(c.get("deps"), c.get("userId")) }));

v1Routes.get("/tryon/:id", async (c) => c.json(await getTryon(c.get("deps"), c.get("userId"), c.req.param("id"))));

v1Routes.post("/tryon/:id/retry", validate("json", tryOnRetrySchema), async (c) => {
  return c.json(await retryTryon(c.get("deps"), c.get("userId"), c.req.param("id"), c.req.valid("json").reason), 202);
});

// ---------------------------------------------------------------- Stylist

v1Routes.get("/stylist/messages", async (c) => c.json({ messages: await listMessages(c.get("deps"), c.get("userId")) }));

v1Routes.post("/stylist/messages", validate("json", stylistMessageSchema), async (c) => {
  return c.json({ messages: await sendMessage(c.get("deps"), c.get("userId"), c.req.valid("json").message) }, 201);
});

// ---------------------------------------------------------------- Planner

v1Routes.get("/planner", async (c) => c.json({ days: await getWeek(c.get("deps"), c.get("userId")) }));

v1Routes.put("/planner", validate("json", plannerUpsertSchema), async (c) => {
  await upsertEntry(c.get("deps"), c.get("userId"), c.req.valid("json"));
  return c.json({ days: await getWeek(c.get("deps"), c.get("userId")) });
});

v1Routes.delete("/planner/:date", async (c) => {
  await deleteEntry(c.get("deps"), c.get("userId"), c.req.param("date"));
  return c.json({ ok: true });
});

v1Routes.post("/planner/suggest", validate("json", plannerSuggestSchema), async (c) => {
  await suggestForDay(c.get("deps"), c.get("userId"), c.req.valid("json").date);
  return c.json({ days: await getWeek(c.get("deps"), c.get("userId")) });
});

// ---------------------------------------------------------------- Referral

v1Routes.get("/referral", async (c) => c.json(await getReferral(c.get("deps"), c.get("userId"))));

v1Routes.post("/referral/redeem", validate("json", referralRedeemSchema), async (c) => {
  const { code, deviceId } = c.req.valid("json");
  return c.json(await redeemCode(c.get("deps"), c.get("userId"), code, deviceId));
});

v1Routes.post("/referral/payout", validate("json", payoutRequestSchema), async (c) => {
  const { ewallet, accountNumber } = c.req.valid("json");
  return c.json(await requestPayout(c.get("deps"), c.get("userId"), ewallet, accountNumber), 201);
});
