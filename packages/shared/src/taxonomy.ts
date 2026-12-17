/**
 * Taksonomi lokal Moodis. Dipakai oleh VLM tagging, filter lemari,
 * pencarian katalog, dan penyusunan outfit.
 */

export const CATEGORIES = [
  "atasan",
  "bawahan",
  "dress",
  "outer",
  "sepatu",
  "tas",
  "hijab",
  "aksesoris",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<Category, string> = {
  atasan: "Atasan",
  bawahan: "Bawahan",
  dress: "Dress",
  outer: "Outer",
  sepatu: "Sepatu",
  tas: "Tas",
  hijab: "Hijab",
  aksesoris: "Aksesoris",
};

/** Acara khas Indonesia (slide 3, 4, 25). */
export const OCCASIONS = [
  "kasual",
  "ngantor",
  "kampus",
  "kondangan",
  "lebaran",
  "hangout",
  "olahraga",
] as const;
export type Occasion = (typeof OCCASIONS)[number];

export const OCCASION_LABEL: Record<Occasion, string> = {
  kasual: "Kasual",
  ngantor: "Ngantor",
  kampus: "Kampus",
  kondangan: "Kondangan",
  lebaran: "Lebaran",
  hangout: "Hangout",
  olahraga: "Olahraga",
};

/** Gaya: dari kasual dan streetwear sampai batik dan busana muslim. */
export const STYLES = [
  "kasual",
  "klasik",
  "streetwear",
  "formal",
  "modest",
  "batik_modern",
  "minimalis",
] as const;
export type Style = (typeof STYLES)[number];

export const STYLE_LABEL: Record<Style, string> = {
  kasual: "Kasual",
  klasik: "Klasik",
  streetwear: "Streetwear",
  formal: "Formal",
  modest: "Modest",
  batik_modern: "Batik modern",
  minimalis: "Minimalis",
};

export const PATTERNS = [
  "polos",
  "batik",
  "garis",
  "kotak",
  "bunga",
  "polkadot",
  "lurik",
  "tenun",
  "motif_lain",
] as const;
export type Pattern = (typeof PATTERNS)[number];

export const COLORS = [
  "hitam",
  "putih",
  "krem",
  "coklat",
  "abu",
  "navy",
  "biru",
  "hijau",
  "sage",
  "merah",
  "maroon",
  "pink",
  "ungu",
  "kuning",
  "oranye",
  "multi",
] as const;
export type Color = (typeof COLORS)[number];

/**
 * Slot yang membentuk satu outfit lengkap. Dress mengisi slot atasan+bawahan.
 * Urutan dipakai oleh penyusun kolase try-on.
 */
export const OUTFIT_SLOTS = [
  "hijab",
  "outer",
  "atasan",
  "bawahan",
  "dress",
  "sepatu",
  "tas",
  "aksesoris",
] as const satisfies readonly Category[];

export function isCategory(v: unknown): v is Category {
  return typeof v === "string" && (CATEGORIES as readonly string[]).includes(v);
}
export function isOccasion(v: unknown): v is Occasion {
  return typeof v === "string" && (OCCASIONS as readonly string[]).includes(v);
}
export function isStyle(v: unknown): v is Style {
  return typeof v === "string" && (STYLES as readonly string[]).includes(v);
}
export function isPattern(v: unknown): v is Pattern {
  return typeof v === "string" && (PATTERNS as readonly string[]).includes(v);
}
export function isColor(v: unknown): v is Color {
  return typeof v === "string" && (COLORS as readonly string[]).includes(v);
}
