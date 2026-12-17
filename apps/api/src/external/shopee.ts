/**
 * Shopee Affiliate Open API (resmi, bukan scraping — slide 15).
 * GraphQL dengan tanda tangan SHA256(appId + timestamp + payload + secret).
 */
import { sha256Hex } from "../lib/crypto";

export interface CatalogProduct {
  externalId: string;
  name: string;
  priceIdr: number;
  imageUrl: string;
  shopName: string;
  affiliateUrl: string;
  commissionRate: number;
  /** Toko Star/Star+/Mall (komisi hanya untuk toko ini) */
  eligibleShop: boolean;
  hasXtra: boolean;
}

export interface CatalogSource {
  search(keyword: string, page: number, limit: number): Promise<{ products: CatalogProduct[]; hasNext: boolean }>;
}

const ENDPOINT = "https://open-api.affiliate.shopee.co.id/graphql";

export class ShopeeAffiliateClient implements CatalogSource {
  constructor(
    private readonly appId: string,
    private readonly secret: string,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly now: () => number = () => Date.now(),
  ) {}

  async query<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const payload = JSON.stringify({ query, variables });
    const ts = Math.floor(this.now() / 1000);
    const signature = await sha256Hex(`${this.appId}${ts}${payload}${this.secret}`);
    const r = await this.fetchImpl(ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `SHA256 Credential=${this.appId}, Timestamp=${ts}, Signature=${signature}`,
      },
      body: payload,
    });
    if (!r.ok) throw new Error(`Shopee ${r.status}: ${(await r.text()).slice(0, 300)}`);
    const json = (await r.json()) as { data?: T; errors?: Array<{ message: string }> };
    if (json.errors?.length) throw new Error(`Shopee: ${json.errors.map((e) => e.message).join("; ")}`);
    if (!json.data) throw new Error("Shopee: respons kosong");
    return json.data;
  }

  async search(keyword: string, page: number, limit: number) {
    type Node = {
      itemId: number | string;
      productName: string;
      priceMin: string | number;
      imageUrl: string;
      shopName: string;
      offerLink: string;
      commissionRate: string | number;
      sellerCommissionRate?: string | number | null;
      shopType?: number[] | null;
    };
    const data = await this.query<{
      productOfferV2: { nodes: Node[]; pageInfo: { hasNextPage: boolean } };
    }>(
      `query ($keyword: String, $page: Int, $limit: Int) {
        productOfferV2(keyword: $keyword, sortType: 2, page: $page, limit: $limit) {
          nodes { itemId productName priceMin imageUrl shopName offerLink commissionRate sellerCommissionRate shopType }
          pageInfo { page limit hasNextPage }
        }
      }`,
      { keyword, page, limit },
    );
    const products = data.productOfferV2.nodes.map((n): CatalogProduct => {
      const seller = Number(n.sellerCommissionRate ?? 0);
      return {
        externalId: `shopee:${n.itemId}`,
        name: n.productName,
        priceIdr: Math.round(Number(n.priceMin)),
        imageUrl: n.imageUrl,
        shopName: n.shopName,
        affiliateUrl: n.offerLink,
        commissionRate: Number(n.commissionRate),
        eligibleShop: Array.isArray(n.shopType) ? n.shopType.length > 0 : true,
        hasXtra: seller > 0,
      };
    });
    return { products, hasNext: data.productOfferV2.pageInfo.hasNextPage };
  }
}
