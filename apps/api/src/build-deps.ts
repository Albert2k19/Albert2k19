import { createAiProviders, type AiEnv } from "./ai";
import { createAuth, type AuthEnv } from "./auth";
import type { DB } from "./db/client";
import type { Config, Deps } from "./deps";
import { ExpoNotifier, type Notifier } from "./external/notifier";
import { ShopeeAffiliateClient, type CatalogSource } from "./external/shopee";
import { OpenMeteoWeather, type WeatherProvider } from "./external/weather";
import type { JobQueue } from "./jobs";
import { MediaSigner, type BlobStore } from "./storage/blob";

export interface CoreEnv extends AiEnv, AuthEnv {
  ENVIRONMENT?: string;
  PUBLIC_API_URL?: string;
  GO_URL?: string;
  MEDIA_SIGNING_SECRET?: string;
  ADMIN_TOKEN?: string;
  REVENUECAT_WEBHOOK_AUTH?: string;
  SHOPEE_APP_ID?: string;
  SHOPEE_SECRET?: string;
  EXPO_ACCESS_TOKEN?: string;
  CATALOG_KEYWORDS?: string;
  CORS_ORIGINS?: string;
}

const DEFAULT_KEYWORDS = [
  "blouse wanita", "kemeja batik", "rok plisket", "celana kulot", "dress batik", "gamis",
  "pashmina", "kebaya modern", "kemeja pria", "celana chino", "sneakers", "loafer", "tas selempang",
];

export function configFromEnv(env: CoreEnv): Config {
  const environment = env.ENVIRONMENT === "production" ? "production" : env.ENVIRONMENT === "test" ? "test" : "development";
  const publicApiUrl = env.PUBLIC_API_URL || env.BETTER_AUTH_URL;
  return {
    environment,
    publicApiUrl,
    goUrl: env.GO_URL || `${publicApiUrl.replace(/\/$/, "")}/go`,
    adminToken: env.ADMIN_TOKEN || null,
    revenueCatWebhookAuth: env.REVENUECAT_WEBHOOK_AUTH || null,
    corsOrigins: (env.CORS_ORIGINS || (environment === "production" ? "" : "http://localhost:8081,http://localhost:19006"))
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    catalogKeywords: env.CATALOG_KEYWORDS ? env.CATALOG_KEYWORDS.split(",").map((s) => s.trim()).filter(Boolean) : DEFAULT_KEYWORDS,
  };
}

export function assertProductionEnv(env: CoreEnv) {
  if (env.ENVIRONMENT !== "production") return;
  const missing = ["BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "MEDIA_SIGNING_SECRET"].filter((k) => !env[k as keyof CoreEnv]);
  if (missing.length) throw new Error(`Variabel produksi belum diisi: ${missing.join(", ")}`);
}

export function buildDeps(
  env: CoreEnv,
  parts: { db: DB; blob: BlobStore; jobs: JobQueue; notifier?: Notifier; weather?: WeatherProvider; catalog?: CatalogSource | null; now?: () => Date },
): { deps: Deps; auth: ReturnType<typeof createAuth> } {
  assertProductionEnv(env);
  const config = configFromEnv(env);
  const now = parts.now ?? (() => new Date());
  const deps: Deps = {
    db: parts.db,
    blob: parts.blob,
    media: new MediaSigner(env.MEDIA_SIGNING_SECRET || env.BETTER_AUTH_SECRET, config.publicApiUrl, now),
    ai: createAiProviders(env),
    jobs: parts.jobs,
    notifier: parts.notifier ?? new ExpoNotifier(env.EXPO_ACCESS_TOKEN),
    weather: parts.weather ?? new OpenMeteoWeather(),
    catalog:
      parts.catalog !== undefined
        ? parts.catalog
        : env.SHOPEE_APP_ID && env.SHOPEE_SECRET
          ? new ShopeeAffiliateClient(env.SHOPEE_APP_ID, env.SHOPEE_SECRET)
          : null,
    config,
    now,
  };
  return { deps, auth: createAuth(parts.db, env) };
}
