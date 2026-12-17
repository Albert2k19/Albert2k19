/**
 * Data contoh untuk pengembangan lokal dan demo (bukan produk asli).
 * Di produksi katalog diisi oleh sinkronisasi Shopee Affiliate API dan kurasi admin.
 * Gambar memakai ilustrasi SVG; link beli mengarah ke pencarian Shopee biasa.
 */
import { eq } from "drizzle-orm";
import type { Category, Color, Occasion, Pattern, Style } from "@moodis/shared";
import { inspoCards, items } from "../db/schema";
import { mockGarmentImage } from "../ai/mock";
import type { Deps } from "../deps";
import { processItem } from "../services/items";

interface SeedItem {
  id: string;
  name: string;
  category: Category;
  colors: Color[];
  pattern: Pattern;
  occasions: Occasion[];
  styles: Style[];
  priceIdr: number;
  shopName: string;
  isLocalBrand?: boolean;
}

export const DEMO_CATALOG: SeedItem[] = [
  { id: "cat_demo_blouse_sage", name: "Blouse linen sage", category: "atasan", colors: ["sage"], pattern: "polos", occasions: ["ngantor", "kampus", "kondangan"], styles: ["klasik", "modest", "minimalis"], priceIdr: 129_000, shopName: "Toko Contoh A" },
  { id: "cat_demo_kemeja_putih", name: "Kemeja katun putih", category: "atasan", colors: ["putih"], pattern: "polos", occasions: ["ngantor", "kampus"], styles: ["minimalis", "klasik", "kasual"], priceIdr: 99_000, shopName: "Toko Contoh B" },
  { id: "cat_demo_kemeja_batik", name: "Kemeja batik modern", category: "atasan", colors: ["navy", "krem"], pattern: "batik", occasions: ["ngantor", "kondangan"], styles: ["batik_modern", "klasik"], priceIdr: 189_000, shopName: "Brand Lokal Contoh", isLocalBrand: true },
  { id: "cat_demo_kaos_hitam", name: "Kaos oversize hitam", category: "atasan", colors: ["hitam"], pattern: "polos", occasions: ["kasual", "hangout", "kampus"], styles: ["streetwear", "kasual"], priceIdr: 79_000, shopName: "Toko Contoh C" },
  { id: "cat_demo_tunik_krem", name: "Tunik rayon krem", category: "atasan", colors: ["krem"], pattern: "polos", occasions: ["kampus", "lebaran", "ngantor"], styles: ["modest", "kasual"], priceIdr: 115_000, shopName: "Toko Contoh D" },
  { id: "cat_demo_kemeja_coklat", name: "Kemeja tencel taupe", category: "atasan", colors: ["coklat"], pattern: "polos", occasions: ["ngantor", "hangout"], styles: ["minimalis", "klasik"], priceIdr: 139_000, shopName: "Toko Contoh B" },
  { id: "cat_demo_rok_plisket", name: "Rok plisket", category: "bawahan", colors: ["coklat"], pattern: "polos", occasions: ["ngantor", "kampus", "kondangan"], styles: ["modest", "klasik"], priceIdr: 149_000, shopName: "Toko Contoh A" },
  { id: "cat_demo_kulot_krem", name: "Celana kulot krem", category: "bawahan", colors: ["krem"], pattern: "polos", occasions: ["ngantor", "kampus", "lebaran"], styles: ["modest", "minimalis", "kasual"], priceIdr: 119_000, shopName: "Toko Contoh D" },
  { id: "cat_demo_jeans", name: "Jeans lurus biru", category: "bawahan", colors: ["navy"], pattern: "polos", occasions: ["kasual", "kampus", "hangout"], styles: ["kasual", "streetwear"], priceIdr: 179_000, shopName: "Toko Contoh C" },
  { id: "cat_demo_celana_bahan", name: "Celana bahan hitam", category: "bawahan", colors: ["hitam"], pattern: "polos", occasions: ["ngantor"], styles: ["formal", "minimalis", "klasik"], priceIdr: 135_000, shopName: "Toko Contoh B" },
  { id: "cat_demo_cargo", name: "Celana cargo abu", category: "bawahan", colors: ["abu"], pattern: "polos", occasions: ["kasual", "hangout"], styles: ["streetwear"], priceIdr: 159_000, shopName: "Toko Contoh C" },
  { id: "cat_demo_dress_parang", name: "Dress batik parang", category: "dress", colors: ["coklat", "krem"], pattern: "batik", occasions: ["kondangan", "lebaran"], styles: ["batik_modern", "klasik"], priceIdr: 259_000, shopName: "Brand Lokal Contoh", isLocalBrand: true },
  { id: "cat_demo_gamis_sage", name: "Gamis polos sage", category: "dress", colors: ["sage"], pattern: "polos", occasions: ["lebaran", "kondangan"], styles: ["modest", "klasik"], priceIdr: 229_000, shopName: "Toko Contoh D" },
  { id: "cat_demo_dress_maroon", name: "Dress midi maroon", category: "dress", colors: ["maroon"], pattern: "polos", occasions: ["kondangan", "hangout"], styles: ["klasik", "formal"], priceIdr: 199_000, shopName: "Toko Contoh A" },
  { id: "cat_demo_blazer", name: "Blazer oversize krem", category: "outer", colors: ["krem"], pattern: "polos", occasions: ["ngantor"], styles: ["formal", "minimalis"], priceIdr: 249_000, shopName: "Toko Contoh B" },
  { id: "cat_demo_cardigan", name: "Cardigan rajut abu", category: "outer", colors: ["abu"], pattern: "polos", occasions: ["kampus", "kasual"], styles: ["kasual", "modest"], priceIdr: 129_000, shopName: "Toko Contoh D" },
  { id: "cat_demo_outer_tenun", name: "Outer tenun", category: "outer", colors: ["maroon", "krem"], pattern: "tenun", occasions: ["kondangan", "hangout"], styles: ["batik_modern"], priceIdr: 219_000, shopName: "Brand Lokal Contoh", isLocalBrand: true },
  { id: "cat_demo_pashmina", name: "Pashmina voal krem pasir", category: "hijab", colors: ["krem"], pattern: "polos", occasions: ["ngantor", "kondangan", "lebaran", "kampus"], styles: ["modest"], priceIdr: 59_000, shopName: "Toko Contoh D" },
  { id: "cat_demo_segiempat", name: "Hijab segi empat sage", category: "hijab", colors: ["sage"], pattern: "polos", occasions: ["kampus", "ngantor"], styles: ["modest"], priceIdr: 49_000, shopName: "Toko Contoh D" },
  { id: "cat_demo_loafer", name: "Loafer suede", category: "sepatu", colors: ["coklat"], pattern: "polos", occasions: ["ngantor", "kondangan", "kampus"], styles: ["klasik", "minimalis", "modest"], priceIdr: 215_000, shopName: "Brand Lokal Contoh", isLocalBrand: true },
  { id: "cat_demo_sneakers", name: "Sneakers putih", category: "sepatu", colors: ["putih"], pattern: "polos", occasions: ["kasual", "kampus", "hangout"], styles: ["kasual", "streetwear"], priceIdr: 189_000, shopName: "Toko Contoh C" },
  { id: "cat_demo_flat", name: "Flat shoes hitam", category: "sepatu", colors: ["hitam"], pattern: "polos", occasions: ["ngantor", "kondangan"], styles: ["formal", "klasik"], priceIdr: 99_000, shopName: "Toko Contoh A" },
  { id: "cat_demo_tas_hitam", name: "Tas tangan hitam", category: "tas", colors: ["hitam"], pattern: "polos", occasions: ["ngantor", "kondangan"], styles: ["klasik", "formal", "minimalis"], priceIdr: 89_000, shopName: "Toko Contoh A" },
  { id: "cat_demo_tote", name: "Tote bag kanvas", category: "tas", colors: ["krem"], pattern: "polos", occasions: ["kampus", "kasual"], styles: ["kasual", "minimalis"], priceIdr: 69_000, shopName: "Toko Contoh C" },
  { id: "cat_demo_tas_emas", name: "Clutch emas", category: "tas", colors: ["kuning"], pattern: "polos", occasions: ["kondangan", "lebaran"], styles: ["klasik"], priceIdr: 109_000, shopName: "Toko Contoh A" },
];

export const DEMO_INSPO: Array<{ id: string; title: string; occasion: Occasion; style: Style; itemIds: string[] }> = [
  { id: "insp_smart_casual", title: "Smart casual ngantor", occasion: "ngantor", style: "minimalis", itemIds: ["cat_demo_kemeja_putih", "cat_demo_jeans", "cat_demo_tas_hitam", "cat_demo_loafer", "cat_demo_blazer"] },
  { id: "insp_batik_ngantor", title: "Batik modern ngantor", occasion: "ngantor", style: "batik_modern", itemIds: ["cat_demo_kemeja_batik", "cat_demo_celana_bahan", "cat_demo_loafer"] },
  { id: "insp_kondangan_adem", title: "Kondangan adem", occasion: "kondangan", style: "modest", itemIds: ["cat_demo_pashmina", "cat_demo_blouse_sage", "cat_demo_rok_plisket", "cat_demo_tas_hitam", "cat_demo_loafer"] },
  { id: "insp_kondangan_batik", title: "Kondangan batik parang", occasion: "kondangan", style: "batik_modern", itemIds: ["cat_demo_dress_parang", "cat_demo_tas_emas", "cat_demo_flat"] },
  { id: "insp_kampus_santai", title: "Kampus santai", occasion: "kampus", style: "kasual", itemIds: ["cat_demo_kaos_hitam", "cat_demo_cargo", "cat_demo_sneakers", "cat_demo_tote"] },
  { id: "insp_kampus_modest", title: "Kampus modest", occasion: "kampus", style: "modest", itemIds: ["cat_demo_segiempat", "cat_demo_tunik_krem", "cat_demo_kulot_krem", "cat_demo_sneakers", "cat_demo_tote"] },
  { id: "insp_lebaran", title: "Silaturahmi Lebaran", occasion: "lebaran", style: "modest", itemIds: ["cat_demo_pashmina", "cat_demo_gamis_sage", "cat_demo_tas_emas", "cat_demo_flat"] },
];

export async function seedDemo(deps: Deps): Promise<void> {
  for (const s of DEMO_CATALOG) {
    const exists = await deps.db.query.items.findFirst({ where: eq(items.id, s.id) });
    if (exists) continue;
    const key = `c/demo/${s.id}.svg`;
    await deps.blob.put(key, mockGarmentImage(s), "image/svg+xml");
    await deps.db.insert(items).values({
      id: s.id,
      ownerId: null,
      source: "catalog",
      status: "processing",
      name: s.name,
      category: s.category,
      colors: s.colors,
      pattern: s.pattern,
      occasions: s.occasions,
      styles: s.styles,
      imageKey: key,
      priceIdr: s.priceIdr,
      shopName: s.shopName,
      isLocalBrand: s.isLocalBrand ?? false,
      externalId: `demo:${s.id}`,
      affiliateUrl: `https://shopee.co.id/search?keyword=${encodeURIComponent(s.name)}`,
      hasXtra: true,
      // tag kurasi dipertahankan; pipeline hanya membuat cutout & embedding
      tagsCorrected: true,
      createdAt: deps.now(),
      updatedAt: deps.now(),
    });
    await processItem(deps, s.id);
  }
  for (const [sort, card] of DEMO_INSPO.entries()) {
    await deps.db
      .insert(inspoCards)
      .values({ ...card, sort, createdAt: deps.now() })
      .onConflictDoNothing();
  }
}
