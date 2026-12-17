/**
 * Entry Cloudflare Workers: API (fetch), antrean pipeline AI (queue), sinkron katalog (cron).
 */
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { createApp } from "./app";
import { buildDeps, type CoreEnv } from "./build-deps";
import * as schema from "./db/schema";
import type { DB } from "./db/client";
import type { Job } from "./jobs";
import { runJob } from "./jobs-runner";
import { R2BlobStore } from "./storage/blob";

export interface WorkerEnv extends CoreEnv {
  HYPERDRIVE: Hyperdrive;
  MEDIA: R2Bucket;
  JOBS: Queue<Job>;
}

function connect(env: WorkerEnv) {
  const sql = postgres(env.HYPERDRIVE.connectionString, { max: 5, fetch_types: false, prepare: true });
  const db = drizzle(sql, { schema }) as unknown as DB;
  return { sql, db };
}

function depsFor(env: WorkerEnv, db: DB) {
  return buildDeps(env, {
    db,
    blob: new R2BlobStore(env.MEDIA),
    jobs: { enqueue: async (job) => void (await env.JOBS.send(job)) },
  });
}

type Built = ReturnType<typeof depsFor>;

const app = createApp((c) => (c.env as unknown as { __built: Built }).__built);

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    // go.moodis.id/<itemId> → /go/<itemId>
    const url = new URL(request.url);
    if (env.GO_URL && url.host === new URL(env.GO_URL).host && !url.pathname.startsWith("/go/")) {
      url.pathname = `/go${url.pathname}`;
      request = new Request(url, request);
    }
    const { sql, db } = connect(env);
    try {
      const built = depsFor(env, db);
      return await app.fetch(request, { ...env, __built: built }, ctx);
    } finally {
      ctx.waitUntil(sql.end({ timeout: 5 }));
    }
  },

  async queue(batch: MessageBatch<Job>, env: WorkerEnv): Promise<void> {
    const { sql, db } = connect(env);
    const { deps } = depsFor(env, db);
    try {
      for (const msg of batch.messages) {
        try {
          await runJob(deps, msg.body);
          msg.ack();
        } catch (e) {
          console.error("[queue] gagal", msg.body, e);
          msg.retry({ delaySeconds: 30 });
        }
      }
    } finally {
      await sql.end({ timeout: 5 });
    }
  },

  async scheduled(_event: ScheduledController, env: WorkerEnv, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(env.JOBS.send({ type: "sync_catalog" }));
  },
} satisfies ExportedHandler<WorkerEnv, Job>;
