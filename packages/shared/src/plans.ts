/**
 * Aturan paket Gratis vs Moodis+ (slide 17) dan harga (slide 10, 17, 18).
 * Ini satu-satunya sumber kebenaran: server menegakkan, aplikasi menampilkan.
 */

export type Plan = "free" | "plus";

export type QuotaKey =
  | "wardrobe_items" // jumlah item di lemari (total)
  | "wardrobe_uploads_daily" // upload per hari
  | "gallery_scan" // berapa kali pindai galeri (gratis: seumur akun)
  | "scan_outfit_daily" // scan + buat outfit per hari
  | "stylist_daily" // pesan AI stylist per hari
  | "tryon_daily" // try-on avatar sendiri per hari
  | "tryon_period"; // try-on avatar sendiri per periode (gratis: seumur akun, plus: per bulan)

export interface PlanLimits {
  /** null = tanpa batas */
  wardrobeItems: number | null;
  wardrobeUploadsDaily: number | null;
  /** null = tanpa batas jumlah pindai */
  galleryScans: number | null;
  galleryPhotosPerScan: number;
  scanOutfitDaily: number;
  stylistDaily: number;
  /** Try-on avatar sendiri. Gratis: total seumur akun. Plus: per bulan. */
  tryonPerPeriod: number;
  tryonPeriod: "lifetime" | "month";
  tryonDaily: number | null;
  plannerLevel: "basic" | "full";
  colorAnalysis: boolean;
}

export const PLAN_LIMITS: Record<Plan, PlanLimits> = {
  free: {
    wardrobeItems: 30,
    wardrobeUploadsDaily: null,
    galleryScans: 1,
    galleryPhotosPerScan: 50,
    scanOutfitDaily: 3,
    stylistDaily: 10,
    tryonPerPeriod: 3,
    tryonPeriod: "lifetime",
    tryonDaily: null,
    plannerLevel: "basic",
    colorAnalysis: false,
  },
  plus: {
    wardrobeItems: null,
    wardrobeUploadsDaily: 50,
    galleryScans: null,
    galleryPhotosPerScan: 200,
    scanOutfitDaily: 30,
    stylistDaily: 100,
    tryonPerPeriod: 100,
    tryonPeriod: "month",
    tryonDaily: 10,
    plannerLevel: "full",
    colorAnalysis: true,
  },
};

export const PRICING = {
  plusMonthlyIdr: 99_000,
  plusYearlyIdr: 790_000,
  /** Paket tambahan +40 try-on (kedua paket) */
  tryonPackIdr: 29_000,
  tryonPackAmount: 40,
  /** Pendapatan bersih per pelanggan setelah PPN & fee toko 15% (slide 17) */
  plusNetIdr: 75_811,
} as const;

/** Planner mingguan terbuka setelah lemari berisi 10 item (slide 10). */
export const PLANNER_UNLOCK_ITEMS = 10;

export const REFERRAL = {
  /** Komisi untuk pengundang saat tagihan pertama teman berhasil */
  commissionIdr: 15_000,
  /** Bonus try-on untuk teman yang memasukkan kode */
  inviteeBonusTryons: 10,
  /** Saldo minimum untuk dicairkan ke e-wallet */
  minPayoutIdr: 50_000,
  /** Batas komisi harian per pengundang (anti-kecurangan) */
  dailyCommissionCap: 10,
  codeLength: 8,
} as const;

export const PRODUCT_IDS = {
  plusMonthly: "moodis_plus_monthly",
  plusYearly: "moodis_plus_yearly",
  tryonPack: "moodis_tryon_pack_40",
  entitlement: "plus",
} as const;

/** Usia minimal pengguna (slide 15). */
export const MIN_AGE = 18;
