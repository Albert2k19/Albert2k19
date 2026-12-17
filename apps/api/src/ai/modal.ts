/**
 * Adapter layanan vision di Modal (lihat services/vision/app.py):
 * SAM 3 (segmentasi), BiRefNet (matting), SigLIP2 (embedding), kolase referensi.
 */
import { toBase64 } from "../lib/dataurl";
import { AI_COSTS_USD } from "./costs";
import type { Billed, ImageInput, ImageOutput, ItemTags, Vision } from "./types";

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export class ModalVision implements Vision {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private async call<T>(path: string, body: Record<string, unknown>): Promise<T> {
    const r = await this.fetchImpl(`${this.baseUrl.replace(/\/$/, "")}${path}`, {
      method: "POST",
      headers: { authorization: `Bearer ${this.token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(`Modal ${path} ${r.status}: ${(await r.text()).slice(0, 300)}`);
    return (await r.json()) as T;
  }

  private billed<T>(value: T, model: string): Billed<T> {
    return { value, provider: "modal", model, costUsd: AI_COSTS_USD.vision };
  }

  async segment(image: ImageInput, label: string): Promise<Billed<ImageOutput>> {
    const res = await this.call<{ image_b64: string }>("/segment", { image_b64: toBase64(image.bytes), label });
    return this.billed({ bytes: fromBase64(res.image_b64), mime: "image/png" }, "sam3");
  }

  async matte(image: ImageInput): Promise<Billed<ImageOutput>> {
    const res = await this.call<{ image_b64: string }>("/matte", { image_b64: toBase64(image.bytes) });
    return this.billed({ bytes: fromBase64(res.image_b64), mime: "image/png" }, "birefnet");
  }

  async embedImage(image: ImageInput, _tags: ItemTags): Promise<Billed<number[]>> {
    const res = await this.call<{ embedding: number[] }>("/embed_image", { image_b64: toBase64(image.bytes) });
    return this.billed(res.embedding, "siglip2");
  }

  async embedText(text: string): Promise<Billed<number[]>> {
    const res = await this.call<{ embedding: number[] }>("/embed_text", { text });
    return this.billed(res.embedding, "siglip2");
  }

  async collage(images: ImageInput[]): Promise<Billed<ImageOutput> | null> {
    const res = await this.call<{ image_b64: string }>("/collage", {
      images_b64: images.map((i) => toBase64(i.bytes)),
    });
    return this.billed({ bytes: fromBase64(res.image_b64), mime: "image/png" }, "collage");
  }
}
