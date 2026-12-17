/**
 * Runtime lokal: PGlite (Postgres + pgvector di proses), penyimpanan memori,
 * antrean inline, dan adapter AI mock. Dipakai oleh server dev dan tes.
 */
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import { createApp } from "../app";
import { buildDeps, type CoreEnv } from "../build-deps";
import type { DB } from "../db/client";
import * as schema from "../db/schema";
import { MemoryNotifier } from "../external/notifier";
import { MockWeather } from "../external/weather";
import { InlineJobQueue } from "../jobs-runner";
import { seedDemo } from "../seed/demo";
import { MemoryBlobStore } from "../storage/blob";
import type { CatalogSource } from "../external/shopee";

export interface LocalRuntimeOptions {
  env?: Partial<CoreEnv>;
  /** Simulasikan pemrosesan latar (status "processing" terlihat di aplikasi) */
  asyncJobs?: boolean;
  dataDir?: string;
  seed?: boolean;
  now?: () => Date;
  catalog?: CatalogSource | null;
}

const MIGRATIONS = fileURLToPath(new URL("../../drizzle", import.meta.url));

export async function createLocalRuntime(opts: LocalRuntimeOptions = {}) {
  const pg = await PGlite.create({ dataDir: opts.dataDir, extensions: { vector } });
  const db = drizzle(pg, { schema }) as unknown as DB;
  await migrate(drizzle(pg), { migrationsFolder: MIGRATIONS });

  const env: CoreEnv = {
    ENVIRONMENT: "development",
    AI_MODE: "mock",
    BETTER_AUTH_SECRET: "dev-secret-ganti-di-produksi-0123456789",
    BETTER_AUTH_URL: "http://localhost:8787",
    PUBLIC_API_URL: "http://localhost:8787",
    MEDIA_SIGNING_SECRET: "dev-media-secret",
    ADMIN_TOKEN: "dev-admin",
    REVENUECAT_WEBHOOK_AUTH: "Bearer dev-revenuecat",
    ...opts.env,
  };
  const jobs = new InlineJobQueue({ async: opts.asyncJobs ?? false });
  const blob = new MemoryBlobStore();
  const notifier = new MemoryNotifier();
  const built = buildDeps(env, {
    db,
    blob,
    jobs,
    notifier,
    weather: new MockWeather(),
    catalog: opts.catalog ?? null,
    now: opts.now,
  });
  jobs.attach(built.deps);
  if (opts.seed ?? true) await seedDemo(built.deps);
  const app = createApp(() => built);
  return { app, ...built, pg, jobs, blob, notifier, env, close: () => pg.close() };
}

export type LocalRuntime = Awaited<ReturnType<typeof createLocalRuntime>>;
