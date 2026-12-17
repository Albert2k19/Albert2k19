import { sql } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  vector,
} from "drizzle-orm/pg-core";

/** Dimensi embedding SigLIP2 (base). */
export const EMBEDDING_DIM = 768;

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

// ---------------------------------------------------------------------------
// Better Auth (login Apple & Google)
// ---------------------------------------------------------------------------

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: ts("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: ts("access_token_expires_at"),
    refreshTokenExpiresAt: ts("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: ts("expires_at").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

// ---------------------------------------------------------------------------
// Profil pengguna Moodis
// ---------------------------------------------------------------------------

export const profiles = pgTable("profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  plan: text("plan", { enum: ["free", "plus"] }).notNull().default("free"),
  plusExpiresAt: ts("plus_expires_at"),
  consentAt: ts("consent_at"),
  ageConfirmedAt: ts("age_confirmed_at"),
  avatarStatus: text("avatar_status", { enum: ["none", "processing", "ready", "failed"] })
    .notNull()
    .default("none"),
  avatarSourceKey: text("avatar_source_key"),
  avatarKey: text("avatar_key"),
  /** Versi avatar; ikut dalam kunci cache try-on supaya avatar baru tidak memakai hasil lama. */
  avatarVersion: integer("avatar_version").notNull().default(0),
  referralCode: text("referral_code").notNull().unique(),
  referredBy: text("referred_by"),
  redeemedCode: text("redeemed_code"),
  /** Try-on tambahan (bonus referral, paket +40) yang dipakai setelah kuota periode habis. */
  bonusTryons: integer("bonus_tryons").notNull().default(0),
  /** Satu perangkat satu akun (anti-kecurangan referral). */
  deviceId: text("device_id").unique(),
  pushToken: text("push_token"),
  city: text("city").notNull().default("Jakarta"),
  lat: doublePrecision("lat").notNull().default(-6.2),
  lon: doublePrecision("lon").notNull().default(106.816666),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

// ---------------------------------------------------------------------------
// Items: lemari pengguna DAN katalog produk dalam satu tabel (slide 12)
// ---------------------------------------------------------------------------

export const items = pgTable(
  "items",
  {
    id: text("id").primaryKey(),
    /** null = item katalog */
    ownerId: text("owner_id").references(() => user.id, { onDelete: "cascade" }),
    source: text("source", { enum: ["wardrobe", "catalog"] }).notNull(),
    status: text("status", { enum: ["processing", "ready", "failed"] })
      .notNull()
      .default("processing"),
    name: text("name").notNull().default("Item baru"),
    category: text("category").notNull().default("atasan"),
    colors: text("colors").array().notNull().default(sql`'{}'::text[]`),
    pattern: text("pattern").notNull().default("polos"),
    occasions: text("occasions").array().notNull().default(sql`'{}'::text[]`),
    styles: text("styles").array().notNull().default(sql`'{}'::text[]`),
    imageKey: text("image_key"),
    cutoutKey: text("cutout_key"),
    embedding: vector("embedding", { dimensions: EMBEDDING_DIM }),
    // katalog
    priceIdr: integer("price_idr"),
    shopName: text("shop_name"),
    isLocalBrand: boolean("is_local_brand").notNull().default(false),
    externalId: text("external_id"),
    externalImageUrl: text("external_image_url"),
    affiliateUrl: text("affiliate_url"),
    hasXtra: boolean("has_xtra").notNull().default(false),
    active: boolean("active").notNull().default(true),
    // kualitas
    tagsCorrected: boolean("tags_corrected").notNull().default(false),
    error: text("error"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("items_owner_idx").on(t.ownerId, t.createdAt),
    index("items_source_idx").on(t.source, t.active),
    uniqueIndex("items_external_idx").on(t.externalId),
    index("items_embedding_idx").using("hnsw", t.embedding.op("vector_cosine_ops")),
  ],
);

// ---------------------------------------------------------------------------
// Inspo lokal (kurasi admin)
// ---------------------------------------------------------------------------

export const inspoCards = pgTable("inspo_cards", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  occasion: text("occasion").notNull(),
  style: text("style").notNull(),
  coverKey: text("cover_key"),
  itemIds: text("item_ids").array().notNull(),
  sort: integer("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const savedInspo = pgTable(
  "saved_inspo",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    cardId: text("card_id")
      .notNull()
      .references(() => inspoCards.id, { onDelete: "cascade" }),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.cardId] })],
);

// ---------------------------------------------------------------------------
// Outfit hasil "Buat outfit"
// ---------------------------------------------------------------------------

export const outfits = pgTable(
  "outfits",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    occasion: text("occasion").notNull(),
    style: text("style").notNull(),
    score: integer("score").notNull(),
    itemIds: text("item_ids").array().notNull(),
    anchorItemId: text("anchor_item_id"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("outfits_user_idx").on(t.userId, t.createdAt)],
);

// ---------------------------------------------------------------------------
// Try-on
// ---------------------------------------------------------------------------

export const tryons = pgTable(
  "tryons",
  {
    id: text("id").primaryKey(),
    /** null untuk try-on avatar Moodis milik sistem */
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    avatar: text("avatar", { enum: ["self", "moodis"] }).notNull(),
    cacheKey: text("cache_key").notNull(),
    itemIds: text("item_ids").array().notNull(),
    occasion: text("occasion"),
    status: text("status", {
      enum: ["queued", "processing", "succeeded", "failed", "blocked"],
    }).notNull(),
    resultKey: text("result_key"),
    provider: text("provider"),
    error: text("error"),
    /** Diisi jika ini ulangan gratis dari try-on lain */
    retryOf: text("retry_of"),
    retryReason: text("retry_reason"),
    chargedFrom: text("charged_from", { enum: ["period", "bonus"] }),
    costUsd: doublePrecision("cost_usd").notNull().default(0),
    createdAt: ts("created_at").notNull().defaultNow(),
    completedAt: ts("completed_at"),
  },
  (t) => [
    index("tryons_user_idx").on(t.userId, t.createdAt),
    index("tryons_cache_idx").on(t.cacheKey, t.status),
  ],
);

// ---------------------------------------------------------------------------
// Scan outfit dari screenshot
// ---------------------------------------------------------------------------

export const scans = pgTable("scans", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  screenshotKey: text("screenshot_key"),
  result: jsonb("result").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

// ---------------------------------------------------------------------------
// AI stylist
// ---------------------------------------------------------------------------

export const stylistMessages = pgTable(
  "stylist_messages",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["user", "assistant"] }).notNull(),
    content: text("content").notNull(),
    itemIds: text("item_ids").array().notNull().default(sql`'{}'::text[]`),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("stylist_user_idx").on(t.userId, t.createdAt)],
);

// ---------------------------------------------------------------------------
// Planner mingguan
// ---------------------------------------------------------------------------

export const plannerEntries = pgTable(
  "planner_entries",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    title: text("title").notNull(),
    occasion: text("occasion").notNull(),
    note: text("note"),
    itemIds: text("item_ids").array().notNull().default(sql`'{}'::text[]`),
    weather: jsonb("weather").$type<{ tempC: number; summary: string; rainy: boolean } | null>(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("planner_user_date_idx").on(t.userId, t.date)],
);

// ---------------------------------------------------------------------------
// Kuota
// ---------------------------------------------------------------------------

export const usageCounters = pgTable(
  "usage_counters",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    /** "2026-09-28" (harian), "2026-09" (bulanan), "lifetime" */
    period: text("period").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key, t.period] })],
);

// ---------------------------------------------------------------------------
// Ledger biaya AI — setiap panggilan dicatat (slide 12, 15)
// ---------------------------------------------------------------------------

export const aiLedger = pgTable(
  "ai_ledger",
  {
    id: text("id").primaryKey(),
    userId: text("user_id"),
    task: text("task").notNull(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    costUsd: doublePrecision("cost_usd").notNull(),
    ok: boolean("ok").notNull(),
    meta: jsonb("meta"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("ai_ledger_created_idx").on(t.createdAt), index("ai_ledger_user_idx").on(t.userId)],
);

// ---------------------------------------------------------------------------
// Affiliate click log (go.moodis.id)
// ---------------------------------------------------------------------------

export const affiliateClicks = pgTable(
  "affiliate_clicks",
  {
    id: text("id").primaryKey(),
    itemId: text("item_id").notNull(),
    userRef: text("user_ref"),
    placement: text("placement"),
    userAgent: text("user_agent"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("clicks_item_idx").on(t.itemId, t.createdAt)],
);

// ---------------------------------------------------------------------------
// Referral
// ---------------------------------------------------------------------------

export const referrals = pgTable(
  "referrals",
  {
    id: text("id").primaryKey(),
    referrerId: text("referrer_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    inviteeId: text("invitee_id")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    deviceId: text("device_id").notNull(),
    status: text("status", { enum: ["registered", "subscribed"] }).notNull().default("registered"),
    commissionIdr: integer("commission_idr").notNull().default(0),
    commissionStatus: text("commission_status", { enum: ["none", "available", "paid", "capped"] })
      .notNull()
      .default("none"),
    createdAt: ts("created_at").notNull().defaultNow(),
    subscribedAt: ts("subscribed_at"),
  },
  (t) => [index("referrals_referrer_idx").on(t.referrerId)],
);

export const payouts = pgTable("payouts", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  amountIdr: integer("amount_idr").notNull(),
  ewallet: text("ewallet").notNull(),
  accountNumber: text("account_number").notNull(),
  status: text("status", { enum: ["requested", "paid", "rejected"] }).notNull().default("requested"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

// ---------------------------------------------------------------------------
// Webhook RevenueCat (idempoten)
// ---------------------------------------------------------------------------

export const subscriptionEvents = pgTable("subscription_events", {
  id: text("id").primaryKey(),
  userId: text("user_id"),
  type: text("type").notNull(),
  payload: jsonb("payload").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});
