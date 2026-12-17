/**
 * Admin web (slide 12): kurasi inspo, koreksi tag, biaya AI, pencairan referral.
 * Dilindungi ADMIN_TOKEN (header Authorization: Bearer <token>).
 */
import { Hono } from "hono";
import { and, count, desc, eq, gte, sql, sum } from "drizzle-orm";
import { z } from "zod";
import { CATEGORIES, COLORS, OCCASIONS, PATTERNS, STYLES } from "@moodis/shared";
import { validate, type AppEnv } from "../app";
import { affiliateClicks, aiLedger, inspoCards, items, payouts, profiles, user } from "../db/schema";
import { USD_TO_IDR } from "../ai/costs";
import { safeEqual } from "../lib/crypto";
import { newId } from "../lib/ids";
import { AppError, notFound } from "../lib/errors";
import { syncCatalog } from "../services/catalog";
import { toItemDTOs } from "../services/items";
import { ADMIN_HTML } from "./admin-html";

export const adminRoutes = new Hono<AppEnv>();

adminRoutes.get("/", (c) => c.html(ADMIN_HTML));

adminRoutes.use("/api/*", async (c, next) => {
  const token = c.get("deps").config.adminToken;
  const got = (c.req.header("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token || !got || !safeEqual(got, token)) throw new AppError("UNAUTHORIZED", "Token admin salah");
  await next();
});

/** Lima angka utama + biaya AI. */
adminRoutes.get("/api/summary", validate("query", z.object({ days: z.coerce.number().int().min(1).max(90).default(30) })), async (c) => {
  const deps = c.get("deps");
  const since = new Date(deps.now().getTime() - c.req.valid("query").days * 86_400_000);
  const [users] = await deps.db.select({ n: count() }).from(user);
  const [plus] = await deps.db.select({ n: count() }).from(profiles).where(eq(profiles.plan, "plus"));
  const [clicks] = await deps.db.select({ n: count() }).from(affiliateClicks).where(gte(affiliateClicks.createdAt, since));
  const byTask = await deps.db
    .select({ task: aiLedger.task, calls: count(), costUsd: sum(aiLedger.costUsd), failed: sql<number>`sum(case when ${aiLedger.ok} then 0 else 1 end)` })
    .from(aiLedger)
    .where(gte(aiLedger.createdAt, since))
    .groupBy(aiLedger.task)
    .orderBy(desc(sum(aiLedger.costUsd)));
  const totalUsd = byTask.reduce((s, r) => s + Number(r.costUsd ?? 0), 0);
  const activeUsers = await deps.db
    .select({ n: sql<number>`count(distinct ${aiLedger.userId})` })
    .from(aiLedger)
    .where(gte(aiLedger.createdAt, since));
  const active = Number(activeUsers[0]?.n ?? 0);
  return c.json({
    users: users?.n ?? 0,
    plusSubscribers: plus?.n ?? 0,
    activeUsers: active,
    affiliateClicks: clicks?.n ?? 0,
    aiCostIdr: Math.round(totalUsd * USD_TO_IDR),
    aiCostPerActiveUserIdr: active ? Math.round((totalUsd * USD_TO_IDR) / active) : 0,
    byTask: byTask.map((r) => ({
      task: r.task,
      calls: r.calls,
      failed: Number(r.failed ?? 0),
      costIdr: Math.round(Number(r.costUsd ?? 0) * USD_TO_IDR),
    })),
  });
});

adminRoutes.get(
  "/api/items",
  // Hanya katalog: foto lemari pengguna tidak ditampilkan ke admin (privasi)
  validate("query", z.object({ status: z.enum(["processing", "ready", "failed"]).optional() })),
  async (c) => {
    const deps = c.get("deps");
    const q = c.req.valid("query");
    const rows = await deps.db
      .select()
      .from(items)
      .where(and(eq(items.source, "catalog"), q.status ? eq(items.status, q.status) : undefined))
      .orderBy(desc(items.createdAt))
      .limit(200);
    return c.json({ items: await toItemDTOs(deps, rows) });
  },
);

/** Koreksi tag katalog. */
adminRoutes.patch(
  "/api/items/:id",
  validate(
    "json",
    z
      .object({
        name: z.string().min(1).max(80),
        category: z.enum(CATEGORIES),
        colors: z.array(z.enum(COLORS)).min(1),
        pattern: z.enum(PATTERNS),
        occasions: z.array(z.enum(OCCASIONS)),
        styles: z.array(z.enum(STYLES)),
        active: z.boolean(),
        isLocalBrand: z.boolean(),
      })
      .partial(),
  ),
  async (c) => {
    const deps = c.get("deps");
    const id = c.req.param("id");
    const row = await deps.db.query.items.findFirst({ where: and(eq(items.id, id), eq(items.source, "catalog")) });
    if (!row) throw notFound("Item katalog");
    await deps.db.update(items).set({ ...c.req.valid("json"), tagsCorrected: true, updatedAt: deps.now() }).where(eq(items.id, id));
    await deps.jobs.enqueue({ type: "process_item", itemId: id });
    return c.json({ ok: true });
  },
);

const inspoSchema = z.object({
  title: z.string().min(1).max(80),
  occasion: z.enum(OCCASIONS),
  style: z.enum(STYLES),
  itemIds: z.array(z.string()).min(1).max(8),
  sort: z.number().int().default(0),
  active: z.boolean().default(true),
});

adminRoutes.get("/api/inspo", async (c) => {
  const rows = await c.get("deps").db.select().from(inspoCards).orderBy(inspoCards.sort);
  return c.json({ cards: rows });
});

adminRoutes.post("/api/inspo", validate("json", inspoSchema), async (c) => {
  const deps = c.get("deps");
  const id = newId("insp");
  await deps.db.insert(inspoCards).values({ id, ...c.req.valid("json"), createdAt: deps.now() });
  return c.json({ id }, 201);
});

adminRoutes.patch("/api/inspo/:id", validate("json", inspoSchema.partial()), async (c) => {
  const deps = c.get("deps");
  const res = await deps.db.update(inspoCards).set(c.req.valid("json")).where(eq(inspoCards.id, c.req.param("id"))).returning({ id: inspoCards.id });
  if (!res.length) throw notFound("Inspo");
  return c.json({ ok: true });
});

adminRoutes.get("/api/payouts", async (c) => {
  const rows = await c.get("deps").db.select().from(payouts).orderBy(desc(payouts.createdAt)).limit(200);
  return c.json({ payouts: rows });
});

adminRoutes.post("/api/payouts/:id", validate("json", z.object({ status: z.enum(["paid", "rejected"]) })), async (c) => {
  const deps = c.get("deps");
  const res = await deps.db
    .update(payouts)
    .set({ status: c.req.valid("json").status })
    .where(and(eq(payouts.id, c.req.param("id")), eq(payouts.status, "requested")))
    .returning({ id: payouts.id });
  if (!res.length) throw notFound("Pencairan");
  return c.json({ ok: true });
});

adminRoutes.post("/api/catalog/sync", async (c) => {
  return c.json(await syncCatalog(c.get("deps")));
});
