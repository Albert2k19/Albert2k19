import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { zValidator } from "@hono/zod-validator";
import { z, type ZodType } from "zod";
import type { Auth } from "./auth";
import type { Deps } from "./deps";
import { AppError } from "./lib/errors";
import { adminRoutes } from "./routes/admin";
import { publicRoutes } from "./routes/public";
import { v1Routes } from "./routes/v1";

export interface AppVars {
  deps: Deps;
  auth: Auth;
  userId: string;
}
export type AppEnv = { Bindings: Record<string, unknown>; Variables: AppVars };
export type AppContext = Context<AppEnv>;

export type Resolver = (c: Context<AppEnv>) => { deps: Deps; auth: Auth } | Promise<{ deps: Deps; auth: Auth }>;

/** Validator zod dengan format error Moodis. */
export function validate<T extends ZodType>(target: "json" | "query" | "param", schema: T) {
  return zValidator(target, schema, (result) => {
    if (!result.success) {
      const issue = result.error.issues[0];
      const path = issue?.path.join(".");
      throw new AppError("VALIDATION", `${path ? `${path}: ` : ""}${issue?.message ?? "Input tidak valid"}`);
    }
  });
}

export function createApp(resolve: Resolver) {
  const app = new Hono<AppEnv>();

  app.use("*", async (c, next) => {
    const { deps, auth } = await resolve(c);
    c.set("deps", deps);
    c.set("auth", auth);
    await next();
  });

  app.use(
    "*",
    cors({
      origin: (origin, c) => {
        if (!origin) return origin;
        const allowed = (c as AppContext).get("deps").config.corsOrigins;
        if (allowed.includes("*") || allowed.includes(origin)) return origin;
        return null;
      },
      credentials: true,
      allowHeaders: ["content-type", "authorization", "x-device-id"],
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      exposeHeaders: ["set-auth-token"],
      maxAge: 600,
    }),
  );

  app.onError((err, c) => {
    if (err instanceof AppError) {
      return c.json({ error: { code: err.code, message: err.message } }, err.status as 400);
    }
    if (err instanceof HTTPException) {
      return c.json({ error: { code: "VALIDATION", message: err.message } }, err.status);
    }
    if (err instanceof z.ZodError) {
      return c.json({ error: { code: "VALIDATION", message: err.issues[0]?.message ?? "Input tidak valid" } }, 400);
    }
    console.error("[api] error", err);
    return c.json({ error: { code: "INTERNAL", message: "Terjadi kesalahan. Coba lagi." } }, 500);
  });

  app.notFound((c) => c.json({ error: { code: "NOT_FOUND", message: "Endpoint tidak ditemukan" } }, 404));

  app.get("/health", (c) => c.json({ ok: true, aiMode: c.get("deps").ai.mode }));
  app.on(["GET", "POST"], "/api/auth/*", (c) => c.get("auth").handler(c.req.raw));

  app.route("/", publicRoutes);
  app.route("/admin", adminRoutes);
  app.route("/v1", v1Routes);
  return app;
}
