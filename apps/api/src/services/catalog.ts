/** Sinkronisasi katalog harian dari Shopee Affiliate (cron). */
import { eq } from "drizzle-orm";
import { items } from "../db/schema";
import { newId } from "../lib/ids";
import type { Deps } from "../deps";

export async function syncCatalog(deps: Deps): Promise<{ added: number; updated: number }> {
  if (!deps.catalog) return { added: 0, updated: 0 };
  let added = 0;
  let updated = 0;
  for (const keyword of deps.config.catalogKeywords) {
    let res;
    try {
      res = await deps.catalog.search(keyword, 1, 30);
    } catch (e) {
      console.error("[catalog] gagal", keyword, e);
      continue;
    }
    for (const p of res.products) {
      if (!p.eligibleShop) continue; // komisi hanya dari toko Star/Star+/Mall
      const existing = await deps.db.query.items.findFirst({ where: eq(items.externalId, p.externalId) });
      if (existing) {
        await deps.db
          .update(items)
          .set({ priceIdr: p.priceIdr, affiliateUrl: p.affiliateUrl, hasXtra: p.hasXtra, active: true, updatedAt: deps.now() })
          .where(eq(items.id, existing.id));
        updated++;
        continue;
      }
      const id = newId("cat");
      await deps.db.insert(items).values({
        id,
        ownerId: null,
        source: "catalog",
        status: "processing",
        name: p.name.slice(0, 80),
        externalId: p.externalId,
        externalImageUrl: p.imageUrl,
        affiliateUrl: p.affiliateUrl,
        priceIdr: p.priceIdr,
        shopName: p.shopName,
        hasXtra: p.hasXtra,
        createdAt: deps.now(),
        updatedAt: deps.now(),
      });
      // Produk katalog di-tag sekali lalu dipakai ulang semua pengguna
      await deps.jobs.enqueue({ type: "process_item", itemId: id });
      added++;
    }
  }
  return { added, updated };
}
