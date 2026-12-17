/**
 * Tarif per panggilan (slide 22), dalam USD. Dipakai bila vendor tidak
 * mengembalikan biaya aktual. Kurs untuk laporan: Rp16.500/USD.
 */
export const AI_COSTS_USD = {
  /** GPT Image 2.5 via fal, kualitas medium, dua gambar referensi */
  tryon: 0.0266,
  /** Avatar kanonik kualitas tinggi, sekali per pengguna */
  avatar: 0.0575,
  /** Gemini 3.1 Flash-Lite: tagging satu foto ±Rp14 */
  tagging: 14 / 16_500,
  /** Satu pesan AI stylist ±Rp25 */
  stylistMessage: 25 / 16_500,
  /** Nano Banana 2 (cadangan) */
  tryonFallback: 0.039,
  /** Modal: dihitung dari kredit; per panggilan diperkirakan sangat kecil */
  vision: 0.0002,
} as const;

export const USD_TO_IDR = 16_500;

/** Gemini 3.1 Flash-Lite: $0,25 per juta token input, $1,50 output */
export function geminiCostUsd(inputTokens: number, outputTokens: number): number {
  return (inputTokens * 0.25 + outputTokens * 1.5) / 1_000_000;
}
