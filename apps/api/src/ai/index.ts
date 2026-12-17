import { FalGenerator, defaultFalConfigs } from "./fal";
import { GeminiClient, GeminiStylist, GeminiTagger } from "./gemini";
import { createMockProviders } from "./mock";
import { ModalVision } from "./modal";
import type { AiProviders } from "./types";

export interface AiEnv {
  AI_MODE?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GEMINI_STYLIST_MODEL?: string;
  FAL_KEY?: string;
  FAL_TRYON_MODEL?: string;
  FAL_FALLBACK_MODEL?: string;
  MODAL_VISION_URL?: string;
  MODAL_TOKEN?: string;
}

/**
 * AI_MODE=live memakai vendor asli; setiap vendor yang key-nya belum diisi
 * otomatis jatuh ke adapter mock (dan ditandai di log), sehingga bisa diaktifkan bertahap.
 */
export function createAiProviders(env: AiEnv): AiProviders {
  const mock = createMockProviders();
  if (env.AI_MODE !== "live") return mock;

  const providers: AiProviders = { ...mock, mode: "live" };
  if (env.GEMINI_API_KEY) {
    const tagClient = new GeminiClient(env.GEMINI_API_KEY, env.GEMINI_MODEL || "gemini-3.1-flash-lite");
    const chatClient = new GeminiClient(env.GEMINI_API_KEY, env.GEMINI_STYLIST_MODEL || env.GEMINI_MODEL || "gemini-3.1-flash-lite");
    providers.tagger = new GeminiTagger(tagClient);
    providers.stylist = new GeminiStylist(chatClient);
  } else {
    console.warn("[ai] GEMINI_API_KEY kosong → tagging & stylist memakai mock");
  }
  if (env.FAL_KEY) {
    const cfg = defaultFalConfigs(env);
    providers.generator = new FalGenerator("gpt-image", env.FAL_KEY, cfg.primary, cfg.primaryAvatar);
    providers.fallbackGenerator = new FalGenerator("nano-banana", env.FAL_KEY, cfg.fallback, cfg.fallbackAvatar);
  } else {
    console.warn("[ai] FAL_KEY kosong → try-on & avatar memakai mock");
  }
  if (env.MODAL_VISION_URL && env.MODAL_TOKEN) {
    providers.vision = new ModalVision(env.MODAL_VISION_URL, env.MODAL_TOKEN);
  } else {
    console.warn("[ai] MODAL_VISION_URL/MODAL_TOKEN kosong → segmentasi, matting, embedding memakai mock");
  }
  return providers;
}

export type { AiProviders } from "./types";
