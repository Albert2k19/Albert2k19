import { hmacHex, safeEqual } from "../lib/crypto";

export interface StoredBlob {
  bytes: Uint8Array;
  mime: string;
}

export interface BlobStore {
  put(key: string, bytes: Uint8Array, mime: string): Promise<void>;
  get(key: string): Promise<StoredBlob | null>;
  delete(keys: string[]): Promise<void>;
  deletePrefix(prefix: string): Promise<void>;
}

/** Cloudflare R2 (produksi). */
export class R2BlobStore implements BlobStore {
  constructor(private readonly bucket: R2Bucket) {}
  async put(key: string, bytes: Uint8Array, mime: string) {
    await this.bucket.put(key, bytes, { httpMetadata: { contentType: mime } });
  }
  async get(key: string) {
    const obj = await this.bucket.get(key);
    if (!obj) return null;
    return { bytes: new Uint8Array(await obj.arrayBuffer()), mime: obj.httpMetadata?.contentType ?? "application/octet-stream" };
  }
  async delete(keys: string[]) {
    for (let i = 0; i < keys.length; i += 1000) await this.bucket.delete(keys.slice(i, i + 1000));
  }
  async deletePrefix(prefix: string) {
    let cursor: string | undefined;
    do {
      const list = await this.bucket.list({ prefix, cursor });
      if (list.objects.length) await this.bucket.delete(list.objects.map((o) => o.key));
      cursor = list.truncated ? list.cursor : undefined;
    } while (cursor);
  }
}

/** Penyimpanan di memori (dev lokal & tes). */
export class MemoryBlobStore implements BlobStore {
  readonly map = new Map<string, StoredBlob>();
  async put(key: string, bytes: Uint8Array, mime: string) {
    this.map.set(key, { bytes, mime });
  }
  async get(key: string) {
    return this.map.get(key) ?? null;
  }
  async delete(keys: string[]) {
    for (const k of keys) this.map.delete(k);
  }
  async deletePrefix(prefix: string) {
    for (const k of [...this.map.keys()]) if (k.startsWith(prefix)) this.map.delete(k);
  }
}

const URL_TTL_S = 7 * 24 * 3600;

/**
 * URL media bertanda tangan. Foto tubuh pengguna tidak pernah publik:
 * URL hanya berlaku dengan tanda tangan HMAC dan kedaluwarsa.
 * Kedaluwarsa dibulatkan ke hari agar URL stabil untuk cache gambar.
 */
export class MediaSigner {
  constructor(
    private readonly secret: string,
    private readonly baseUrl: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async url(key: string | null | undefined): Promise<string | null> {
    if (!key) return null;
    const day = 86_400;
    const exp = Math.ceil((this.now().getTime() / 1000 + URL_TTL_S) / day) * day;
    const sig = await hmacHex(this.secret, `${key}:${exp}`);
    return `${this.baseUrl.replace(/\/$/, "")}/media/${key.split("/").map(encodeURIComponent).join("/")}?e=${exp}&s=${sig.slice(0, 32)}`;
  }

  async verify(key: string, exp: string | undefined, sig: string | undefined): Promise<boolean> {
    if (!exp || !sig) return false;
    const e = Number(exp);
    if (!Number.isFinite(e) || e * 1000 < this.now().getTime()) return false;
    const expected = (await hmacHex(this.secret, `${key}:${e}`)).slice(0, 32);
    return safeEqual(expected, sig);
  }
}
