/**
 * Adapter fal.ai untuk model generatif: GPT Image 2.5 (utama) dan Nano Banana 2 (cadangan).
 * ID model dan nama parameter bisa diatur lewat env karena katalog model fal sering berubah.
 */
import { AI_COSTS_USD } from "./costs";
import { SafetyBlockedError, type Billed, type ImageGenerator, type ImageInput, type ImageOutput, type TryOnRequest } from "./types";

interface FalImage {
  url: string;
  content_type?: string;
}

export interface FalModelConfig {
  /** mis. "fal-ai/gpt-image-2.5/edit" */
  model: string;
  /** biaya per gambar untuk ledger */
  costUsd: number;
  /** parameter tambahan khusus model, mis. { quality: "medium" } */
  extra?: Record<string, unknown>;
}

export class FalGenerator implements ImageGenerator {
  constructor(
    readonly name: string,
    private readonly apiKey: string,
    private readonly tryonModel: FalModelConfig,
    private readonly avatarModel: FalModelConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private async run(cfg: FalModelConfig, input: Record<string, unknown>): Promise<ImageOutput> {
    const r = await this.fetchImpl(`https://fal.run/${cfg.model}`, {
      method: "POST",
      headers: { authorization: `Key ${this.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ ...input, ...cfg.extra }),
    });
    const bodyText = await r.text();
    if (!r.ok) {
      if (/safety|content[_ ]policy|nsfw|moderation|flagged/i.test(bodyText)) {
        throw new SafetyBlockedError(bodyText.slice(0, 200));
      }
      throw new Error(`fal ${cfg.model} ${r.status}: ${bodyText.slice(0, 300)}`);
    }
    const json = JSON.parse(bodyText) as { images?: FalImage[]; has_nsfw_concepts?: boolean[] };
    if (json.has_nsfw_concepts?.some(Boolean)) throw new SafetyBlockedError();
    const img = json.images?.[0];
    if (!img?.url) throw new Error(`fal ${cfg.model}: tidak ada gambar`);
    const imgRes = await this.fetchImpl(img.url);
    if (!imgRes.ok) throw new Error(`fal: gagal mengunduh hasil (${imgRes.status})`);
    return {
      bytes: new Uint8Array(await imgRes.arrayBuffer()),
      mime: img.content_type ?? imgRes.headers.get("content-type") ?? "image/png",
    };
  }

  async tryOn(req: TryOnRequest): Promise<Billed<ImageOutput>> {
    const value = await this.run(this.tryonModel, {
      prompt: req.prompt,
      image_urls: [req.avatar.url, ...req.references.map((r: ImageInput) => r.url)],
      num_images: 1,
    });
    return { value, provider: "fal", model: this.tryonModel.model, costUsd: this.tryonModel.costUsd };
  }

  async avatar(photo: ImageInput): Promise<Billed<ImageOutput>> {
    const value = await this.run(this.avatarModel, {
      prompt:
        "Create a canonical full-body fashion avatar of this exact person: same face, skin tone, body shape, hairstyle or hijab. " +
        "Standing straight facing the camera, arms relaxed at sides, neutral plain light-beige studio background, soft even lighting, " +
        "wearing simple fitted plain beige top and trousers. Photorealistic, full body head to toe visible, portrait 3:4.",
      image_urls: [photo.url],
      num_images: 1,
    });
    return { value, provider: "fal", model: this.avatarModel.model, costUsd: this.avatarModel.costUsd };
  }
}

export function defaultFalConfigs(env: {
  FAL_TRYON_MODEL?: string;
  FAL_FALLBACK_MODEL?: string;
}): { primary: FalModelConfig; primaryAvatar: FalModelConfig; fallback: FalModelConfig; fallbackAvatar: FalModelConfig } {
  const primaryModel = env.FAL_TRYON_MODEL || "fal-ai/gpt-image-2.5/edit";
  const fallbackModel = env.FAL_FALLBACK_MODEL || "fal-ai/nano-banana-2/edit";
  return {
    primary: { model: primaryModel, costUsd: AI_COSTS_USD.tryon, extra: { quality: "medium", image_size: "1024x1536" } },
    primaryAvatar: { model: primaryModel, costUsd: AI_COSTS_USD.avatar, extra: { quality: "high", image_size: "1024x1536" } },
    fallback: { model: fallbackModel, costUsd: AI_COSTS_USD.tryonFallback, extra: { aspect_ratio: "3:4" } },
    fallbackAvatar: { model: fallbackModel, costUsd: AI_COSTS_USD.tryonFallback, extra: { aspect_ratio: "3:4" } },
  };
}
