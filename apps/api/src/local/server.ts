/**
 * Server dev lokal: `pnpm dev:api` → http://localhost:8787
 * Tanpa akun cloud: database PGlite, penyimpanan memori, AI mode mock.
 * Untuk mencoba vendor AI asli: AI_MODE=live GEMINI_API_KEY=... FAL_KEY=... pnpm dev:api
 */
import { serve } from "@hono/node-server";
import { createLocalRuntime } from "./runtime";

const port = Number(process.env.PORT ?? 8787);
const publicUrl = process.env.PUBLIC_API_URL ?? `http://localhost:${port}`;

const pick = (keys: string[]) =>
  Object.fromEntries(keys.filter((k) => process.env[k]).map((k) => [k, process.env[k]!]));

const rt = await createLocalRuntime({
  asyncJobs: true,
  dataDir: process.env.PGLITE_DIR, // kosong = di memori (reset tiap restart)
  env: {
    BETTER_AUTH_URL: publicUrl,
    PUBLIC_API_URL: publicUrl,
    ...pick([
      "AI_MODE", "GEMINI_API_KEY", "GEMINI_MODEL", "FAL_KEY", "FAL_TRYON_MODEL", "FAL_FALLBACK_MODEL",
      "MODAL_VISION_URL", "MODAL_TOKEN", "CORS_ORIGINS", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET",
      "TRUSTED_ORIGINS", "ADMIN_TOKEN",
    ]),
  },
});

serve({ fetch: rt.app.fetch, port, hostname: "0.0.0.0" }, (info) => {
  console.log(`Moodis API lokal berjalan di ${publicUrl} (port ${info.port}, AI: ${rt.deps.ai.mode})`);
  console.log(`Admin: ${publicUrl}/admin  (token: ${rt.env.ADMIN_TOKEN})`);
});
