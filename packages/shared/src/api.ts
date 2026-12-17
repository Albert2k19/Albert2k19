/**
 * Kontrak API antara aplikasi mobile dan backend.
 * Skema zod dipakai untuk validasi input di server; tipe DTO dipakai oleh klien.
 */
import { z } from "zod";
import {
  CATEGORIES,
  COLORS,
  OCCASIONS,
  PATTERNS,
  STYLES,
  type Category,
  type Color,
  type Occasion,
  type Pattern,
  type Style,
} from "./taxonomy";
import type { Plan } from "./plans";

// ---------- Input schemas ----------

export const consentSchema = z.object({
  /** Persetujuan pemrosesan foto oleh penyedia AI (UU PDP). */
  photoProcessing: z.literal(true),
  /** Konfirmasi usia 18+ */
  ageConfirmed: z.literal(true),
});

/** Gambar dikirim sebagai data URL base64 (jpeg/png/webp). */
export const imageDataSchema = z
  .string()
  .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, "Format gambar tidak valid")
  .max(12_000_000, "Gambar terlalu besar (maks ±9 MB)");

export const avatarCreateSchema = z.object({ photo: imageDataSchema });

export const itemCreateSchema = z.object({ photo: imageDataSchema });

export const gallerySchema = z.object({
  photos: z.array(imageDataSchema).min(1).max(200),
});

export const itemUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    category: z.enum(CATEGORIES),
    colors: z.array(z.enum(COLORS)).min(1).max(4),
    pattern: z.enum(PATTERNS),
    occasions: z.array(z.enum(OCCASIONS)).max(7),
    styles: z.array(z.enum(STYLES)).max(7),
  })
  .partial();

export const scanSchema = z.object({ screenshot: imageDataSchema });

export const outfitGenerateSchema = z.object({
  anchorItemId: z.string().min(1).optional(),
  occasion: z.enum(OCCASIONS),
  style: z.enum(STYLES),
  /** true: item pelengkap hanya dari lemari. false: boleh dari katalog. */
  wardrobeOnly: z.boolean(),
});

export const tryOnCreateSchema = z.object({
  itemIds: z.array(z.string().min(1)).min(1).max(8),
  /** "self" = avatar pengguna (pakai kuota); "moodis" = avatar Moodis (gratis, di-cache per produk) */
  avatar: z.enum(["self", "moodis"]).default("self"),
  occasion: z.enum(OCCASIONS).optional(),
});

export const tryOnRetrySchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export const stylistMessageSchema = z.object({
  message: z.string().trim().min(1).max(1000),
});

export const plannerUpsertSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().trim().min(1).max(80),
  occasion: z.enum(OCCASIONS),
  note: z.string().trim().max(200).optional(),
  itemIds: z.array(z.string()).max(8).optional(),
});

export const plannerSuggestSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const referralRedeemSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{6,12}$/, "Kode undangan tidak valid"),
  deviceId: z.string().min(8).max(128),
});

export const payoutRequestSchema = z.object({
  ewallet: z.enum(["gopay", "ovo", "dana", "shopeepay"]),
  accountNumber: z.string().regex(/^08\d{8,11}$/, "Nomor e-wallet tidak valid"),
});

export const deviceRegisterSchema = z.object({
  deviceId: z.string().min(8).max(128),
  pushToken: z.string().max(256).optional(),
});

// ---------- DTOs ----------

export type ItemSource = "wardrobe" | "catalog";
export type ItemStatus = "processing" | "ready" | "failed";

export interface ItemDTO {
  id: string;
  source: ItemSource;
  status: ItemStatus;
  name: string;
  category: Category;
  colors: Color[];
  pattern: Pattern;
  occasions: Occasion[];
  styles: Style[];
  imageUrl: string | null;
  cutoutUrl: string | null;
  /** Hanya untuk katalog */
  priceIdr: number | null;
  shopName: string | null;
  isLocalBrand: boolean;
  /** URL redirect Moodis (go.moodis.id) — tidak pernah link Shopee mentah */
  buyUrl: string | null;
  createdAt: string;
}

export interface QuotaStatusDTO {
  plan: Plan;
  tryon: { used: number; limit: number; bonus: number; remaining: number; period: "lifetime" | "month" };
  tryonToday: { used: number; limit: number | null };
  scanOutfitToday: { used: number; limit: number };
  stylistToday: { used: number; limit: number };
  wardrobe: { count: number; limit: number | null };
  galleryScans: { used: number; limit: number | null; photosPerScan: number };
}

export interface MeDTO {
  id: string;
  name: string;
  email: string;
  plan: Plan;
  consentAt: string | null;
  avatar: { status: "none" | "processing" | "ready" | "failed"; url: string | null };
  referralCode: string;
  quota: QuotaStatusDTO;
  plannerUnlocked: boolean;
}

export interface OutfitDTO {
  id: string;
  title: string;
  occasion: Occasion;
  style: Style;
  score: number;
  items: ItemDTO[];
  /** Item yang belum ada di lemari pengguna */
  missingItemIds: string[];
  totalMissingPriceIdr: number;
}

export interface InspoCardDTO {
  id: string;
  title: string;
  occasion: Occasion;
  style: Style;
  coverUrl: string | null;
  items: ItemDTO[];
  itemCount: number;
  minPriceIdr: number;
}

export type TryOnStatus = "queued" | "processing" | "succeeded" | "failed" | "blocked";

export interface TryOnDTO {
  id: string;
  status: TryOnStatus;
  avatar: "self" | "moodis";
  occasion: Occasion | null;
  imageUrl: string | null;
  items: ItemDTO[];
  missingItems: ItemDTO[];
  cached: boolean;
  provider: string | null;
  error: string | null;
  createdAt: string;
  remaining: number;
}

export interface ScanResultDTO {
  id: string;
  screenshotUrl: string | null;
  detected: Array<{
    label: string;
    category: Category;
    colors: Color[];
    /** Item di lemari yang cocok (jika ada) */
    inWardrobe: ItemDTO | null;
    /** Alternatif mirip dari katalog */
    similar: ItemDTO[];
  }>;
}

export interface StylistMessageDTO {
  id: string;
  role: "user" | "assistant";
  content: string;
  items: ItemDTO[];
  createdAt: string;
}

export interface PlannerDayDTO {
  date: string;
  entry: {
    id: string;
    title: string;
    occasion: Occasion;
    note: string | null;
    weather: { tempC: number; summary: string; rainy: boolean } | null;
    items: ItemDTO[];
  } | null;
}

export interface ReferralDTO {
  code: string;
  balanceIdr: number;
  pendingIdr: number;
  invitedCount: number;
  subscribedCount: number;
  canPayout: boolean;
  minPayoutIdr: number;
  redeemedCode: string | null;
}

export interface ApiError {
  error: { code: string; message: string };
}

export type ErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "CONSENT_REQUIRED"
  | "AVATAR_REQUIRED"
  | "QUOTA_EXCEEDED"
  | "PLAN_REQUIRED"
  | "CONFLICT"
  | "AI_FAILED"
  | "INTERNAL";
