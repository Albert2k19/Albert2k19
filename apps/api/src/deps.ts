import type { AiProviders } from "./ai/types";
import type { DB } from "./db/client";
import type { CatalogSource } from "./external/shopee";
import type { Notifier } from "./external/notifier";
import type { WeatherProvider } from "./external/weather";
import type { JobQueue } from "./jobs";
import type { BlobStore, MediaSigner } from "./storage/blob";

export interface Config {
  environment: "development" | "production" | "test";
  /** URL publik API (untuk URL media bertanda tangan) */
  publicApiUrl: string;
  /** Basis URL redirect affiliate, mis. https://go.moodis.id */
  goUrl: string;
  adminToken: string | null;
  revenueCatWebhookAuth: string | null;
  /** Origin web yang boleh memanggil API (CORS), mis. http://localhost:8081 */
  corsOrigins: string[];
  /** Kata kunci sinkronisasi katalog harian */
  catalogKeywords: string[];
}

export interface Deps {
  db: DB;
  blob: BlobStore;
  media: MediaSigner;
  ai: AiProviders;
  jobs: JobQueue;
  notifier: Notifier;
  weather: WeatherProvider;
  catalog: CatalogSource | null;
  config: Config;
  now: () => Date;
}
