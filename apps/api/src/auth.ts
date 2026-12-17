/**
 * Better Auth: login Apple dan Google (slide 14).
 * Login email+password hanya aktif di mode development untuk pengujian lokal.
 */
import { expo } from "@better-auth/expo";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer } from "better-auth/plugins/bearer";
import type { DB } from "./db/client";
import * as schema from "./db/schema";

export interface AuthEnv {
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  APPLE_CLIENT_ID?: string;
  APPLE_CLIENT_SECRET?: string;
  APPLE_APP_BUNDLE_IDENTIFIER?: string;
  ENVIRONMENT?: string;
  /** Origin tambahan yang dipercaya, dipisah koma (mis. http://localhost:8081) */
  TRUSTED_ORIGINS?: string;
}

export function createAuth(db: DB, env: AuthEnv) {
  const dev = env.ENVIRONMENT !== "production";
  const socialProviders: Record<string, unknown> = {};
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    socialProviders.google = { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET };
  }
  if (env.APPLE_CLIENT_ID && env.APPLE_CLIENT_SECRET) {
    socialProviders.apple = {
      clientId: env.APPLE_CLIENT_ID,
      clientSecret: env.APPLE_CLIENT_SECRET,
      appBundleIdentifier: env.APPLE_APP_BUNDLE_IDENTIFIER,
    };
  }
  const trusted = ["moodis://", "https://appleid.apple.com"];
  if (dev) trusted.push("exp://", "http://localhost:8081", "http://localhost:19006");
  if (env.TRUSTED_ORIGINS) trusted.push(...env.TRUSTED_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean));

  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    basePath: "/api/auth",
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
    }),
    emailAndPassword: { enabled: dev, minPasswordLength: 8 },
    socialProviders,
    trustedOrigins: trusted,
    plugins: [expo(), bearer()],
    session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24 },
    advanced: { database: { generateId: () => crypto.randomUUID() } },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
