/**
 * Adapter mock: deterministik, tanpa jaringan, tanpa biaya.
 * Dipakai untuk pengembangan lokal, tes otomatis, dan demo sebelum API key tersedia.
 * Biaya tetap dicatat dengan tarif proposal agar laporan biaya bisa diuji.
 */
import {
  CATEGORIES,
  COLORS,
  OCCASIONS,
  STYLES,
  type Category,
  type Color,
  type Occasion,
  type Style,
} from "@moodis/shared";
import { figureSvg, garmentSvg, svgBytes, type FigureSpec, type GarmentSpec } from "../lib/illustrations";
import { EMBEDDING_DIM } from "../db/schema";
import { SafetyBlockedError } from "./types";
import type {
  AiProviders,
  Billed,
  DetectedItem,
  ImageGenerator,
  ImageInput,
  ItemTags,
  StylistLLM,
  Tagger,
  Vision,
} from "./types";
import { AI_COSTS_USD } from "./costs";

function hashBytes(bytes: Uint8Array): number {
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i += Math.max(1, Math.floor(bytes.length / 4096))) {
    h ^= bytes[i] ?? 0;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick<T>(arr: readonly T[], n: number): T {
  return arr[n % arr.length] as T;
}

const MOCK_NAMES: Record<Category, string[]> = {
  atasan: ["Kemeja linen", "Blouse katun", "Kaos basic", "Kemeja batik"],
  bawahan: ["Celana kulot", "Rok plisket", "Jeans lurus", "Celana bahan"],
  dress: ["Dress batik parang", "Dress midi", "Gamis polos"],
  outer: ["Blazer oversize", "Cardigan rajut", "Kimono outer"],
  sepatu: ["Loafer suede", "Sneakers putih", "Flat shoes"],
  tas: ["Tas selempang", "Tote bag kanvas", "Tas tangan kulit"],
  hijab: ["Pashmina voal", "Hijab segi empat", "Bergo instan"],
  aksesoris: ["Jam tangan", "Kalung mutiara", "Bros"],
};

const CATEGORY_OCCASIONS: Record<Category, Occasion[]> = {
  atasan: ["ngantor", "kampus", "kasual"],
  bawahan: ["ngantor", "kampus", "kasual"],
  dress: ["kondangan", "lebaran", "hangout"],
  outer: ["ngantor", "kampus"],
  sepatu: ["ngantor", "kasual", "kondangan"],
  tas: ["ngantor", "kondangan", "hangout"],
  hijab: ["ngantor", "kondangan", "lebaran"],
  aksesoris: ["kondangan", "hangout"],
};

export function mockTagsFromSeed(seed: number): ItemTags {
  const category = pick(CATEGORIES, seed);
  const colors: Color[] = [pick(COLORS.slice(0, 15), seed >>> 3)];
  const name = pick(MOCK_NAMES[category], seed >>> 7);
  const pattern = name.toLowerCase().includes("batik") ? "batik" : "polos";
  const styles: Style[] = [pick(STYLES, seed >>> 11)];
  return {
    name,
    category,
    colors,
    pattern,
    occasions: CATEGORY_OCCASIONS[category],
    styles,
    background: (seed >>> 13) % 3 === 0 ? "worn" : "plain",
  };
}

class MockTagger implements Tagger {
  async tagItem(image: ImageInput): Promise<Billed<ItemTags>> {
    return { value: mockTagsFromSeed(hashBytes(image.bytes)), provider: "mock", model: "mock-vlm", costUsd: AI_COSTS_USD.tagging };
  }

  async detectOutfit(image: ImageInput): Promise<Billed<DetectedItem[]>> {
    const seed = hashBytes(image.bytes);
    const hijab = seed % 2 === 0;
    const base: Array<[Category, Color]> = [
      ["atasan", pick(["sage", "putih", "krem", "navy"] as const, seed >>> 2)],
      ["bawahan", pick(["coklat", "hitam", "abu", "krem"] as const, seed >>> 4)],
      ["sepatu", pick(["coklat", "putih", "hitam"] as const, seed >>> 6)],
      ["tas", pick(["hitam", "coklat", "krem"] as const, seed >>> 8)],
    ];
    if (hijab) base.unshift(["hijab", "krem"]);
    const value: DetectedItem[] = base.map(([category, color], i) => ({
      name: pick(MOCK_NAMES[category], seed >>> (i + 1)),
      category,
      colors: [color],
      pattern: "polos",
      occasions: CATEGORY_OCCASIONS[category],
      styles: hijab ? ["modest"] : ["kasual"],
      box: [0.2, 0.1 + i * 0.15, 0.6, 0.2],
    }));
    return { value, provider: "mock", model: "mock-vlm", costUsd: AI_COSTS_USD.tagging };
  }
}

/** Embedding mock: bag-of-words terhash dari metadata → item dengan tag mirip berdekatan. */
export function textEmbedding(text: string): number[] {
  const v = new Array<number>(EMBEDDING_DIM).fill(0);
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9_]+/)
    .filter(Boolean);
  for (const t of tokens) {
    const h = hashString(t);
    v[h % EMBEDDING_DIM]! += 1;
    v[(h >>> 10) % EMBEDDING_DIM]! += 0.5;
  }
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / norm);
}

export function tagsToText(t: Pick<ItemTags, "name" | "category" | "colors" | "pattern" | "occasions" | "styles">): string {
  // kategori & warna diulang agar berbobot lebih besar dalam pencarian
  return [t.category, t.category, ...t.colors, ...t.colors, t.pattern, t.name, ...t.occasions, ...t.styles].join(" ");
}

class MockVision implements Vision {
  async segment(image: ImageInput): Promise<Billed<{ bytes: Uint8Array; mime: string }>> {
    return { value: { bytes: image.bytes, mime: image.mime }, provider: "mock", model: "mock-sam", costUsd: 0 };
  }
  async matte(image: ImageInput): Promise<Billed<{ bytes: Uint8Array; mime: string }>> {
    return { value: { bytes: image.bytes, mime: image.mime }, provider: "mock", model: "mock-matting", costUsd: 0 };
  }
  async embedImage(_image: ImageInput, tags: ItemTags): Promise<Billed<number[]>> {
    return { value: textEmbedding(tagsToText(tags)), provider: "mock", model: "mock-siglip", costUsd: 0 };
  }
  async embedText(text: string): Promise<Billed<number[]>> {
    return { value: textEmbedding(text), provider: "mock", model: "mock-siglip", costUsd: 0 };
  }
  async collage(): Promise<null> {
    return null;
  }
}

class MockGenerator implements ImageGenerator {
  constructor(readonly name: string) {}

  async tryOn(req: Parameters<ImageGenerator["tryOn"]>[0]): Promise<Billed<{ bytes: Uint8Array; mime: string }>> {
    if (req.prompt.includes("__MOCK_SAFETY_BLOCK__") && this.name === "mock-gpt-image") {
      throw new SafetyBlockedError();
    }
    const spec: FigureSpec = {};
    for (const it of req.items) {
      const g: GarmentSpec = { category: it.category, colors: it.colors, pattern: it.pattern };
      switch (it.category) {
        case "hijab": spec.hijab = g; break;
        case "atasan": spec.top = g; break;
        case "bawahan": spec.bottom = g; break;
        case "dress": spec.dress = g; break;
        case "outer": spec.outer = g; break;
        case "sepatu": spec.shoes = g; break;
        case "tas": spec.bag = g; break;
        default: break;
      }
    }
    if (req.hijab && !spec.hijab) spec.hijab = { category: "hijab", colors: ["krem"], pattern: "polos" };
    return {
      value: { bytes: svgBytes(figureSvg(spec)), mime: "image/svg+xml" },
      provider: "mock",
      model: this.name,
      costUsd: AI_COSTS_USD.tryon,
    };
  }

  async avatar(): Promise<Billed<{ bytes: Uint8Array; mime: string }>> {
    const spec: FigureSpec = {
      top: { category: "atasan", colors: ["krem"], pattern: "polos" },
      bottom: { category: "bawahan", colors: ["krem"], pattern: "polos" },
    };
    return {
      value: { bytes: svgBytes(figureSvg(spec)), mime: "image/svg+xml" },
      provider: "mock",
      model: this.name,
      costUsd: AI_COSTS_USD.avatar,
    };
  }
}

const OCCASION_WORDS: Array<[RegExp, Occasion]> = [
  [/kondangan|nikah|resepsi|wedding/, "kondangan"],
  [/kantor|ngantor|meeting|rapat|kerja/, "ngantor"],
  [/kampus|kuliah|kelas/, "kampus"],
  [/lebaran|idul|halal ?bihalal/, "lebaran"],
  [/hangout|nongkrong|jalan|ngopi|date/, "hangout"],
  [/olahraga|gym|lari|jogging/, "olahraga"],
];

class MockStylist implements StylistLLM {
  async reply(
    history: Parameters<StylistLLM["reply"]>[0],
    tools: Parameters<StylistLLM["reply"]>[1],
    ctx: Parameters<StylistLLM["reply"]>[2],
  ): Promise<Billed<{ text: string; itemIds: string[] }>> {
    const last = [...history].reverse().find((t) => t.role === "user")?.content.toLowerCase() ?? "";
    const occasion = OCCASION_WORDS.find(([re]) => re.test(last))?.[1] ?? "kasual";
    const query = `${occasion} ${last}`;
    const tops = await tools.searchWardrobe(query, "atasan");
    const bottoms = await tools.searchWardrobe(query, "bawahan");
    const picks = [tops[0], bottoms[0]].filter((x): x is { id: string; summary: string } => Boolean(x));
    let text: string;
    if (picks.length === 2) {
      text = `Untuk ${occasion}, coba padukan ${picks[0]!.summary} dengan ${picks[1]!.summary} dari lemarimu. Tambahkan sepatu netral supaya tetap rapi.`;
    } else {
      const cat = await tools.searchCatalog(query);
      picks.push(...cat.slice(0, 2));
      text =
        ctx.wardrobeCount === 0
          ? `Lemarimu masih kosong, ${ctx.name}. Untuk ${occasion}, ini beberapa pilihan dari katalog yang bisa jadi awal.`
          : `Untuk ${occasion}, item di lemarimu belum lengkap. Ini pelengkap dari katalog yang cocok.`;
    }
    return {
      value: { text, itemIds: picks.map((p) => p.id) },
      provider: "mock",
      model: "mock-llm",
      costUsd: AI_COSTS_USD.stylistMessage,
    };
  }
}

export function createMockProviders(): AiProviders {
  return {
    mode: "mock",
    tagger: new MockTagger(),
    vision: new MockVision(),
    generator: new MockGenerator("mock-gpt-image"),
    fallbackGenerator: new MockGenerator("mock-nano-banana"),
    stylist: new MockStylist(),
  };
}

/** Untuk seed katalog: ilustrasi item sesuai tag. */
export function mockGarmentImage(tags: Pick<ItemTags, "category" | "colors" | "pattern">): Uint8Array {
  return svgBytes(garmentSvg(tags));
}
