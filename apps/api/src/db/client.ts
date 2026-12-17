import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "./schema";

export type Schema = typeof schema;
/** Bisa postgres.js (Workers + Hyperdrive) atau PGlite (lokal & tes). */
export type DB = PgDatabase<PgQueryResultHKT, Schema>;
