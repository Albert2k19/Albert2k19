/**
 * Lapisan AI. Setiap model dibungkus adapter (slide 12: "Setiap model AI punya adapter"),
 * sehingga vendor bisa diganti di satu file. Setiap panggilan mengembalikan biaya
 * agar bisa dicatat di ledger.
 */
import type { Category, Color, Occasion, Pattern, Style } from "@moodis/shared";

export interface ImageInput {
  bytes: Uint8Array;
  mime: string;
  /** URL publik bertanda tangan, untuk vendor yang mengambil gambar lewat URL (fal). */
  url: string;
}

export interface ImageOutput {
  bytes: Uint8Array;
  mime: string;
}

export interface Billed<T> {
  value: T;
  provider: string;
  model: string;
  costUsd: number;
}

export interface ItemTags {
  name: string;
  category: Category;
  colors: Color[];
  pattern: Pattern;
  occasions: Occasion[];
  styles: Style[];
  /** plain = latar polos (langsung matting); worn = dipakai orang/ramai (SAM dulu) */
  background: "plain" | "worn";
}

export interface DetectedItem extends Omit<ItemTags, "background"> {
  /** Kotak relatif 0..1 [x, y, w, h] */
  box: [number, number, number, number] | null;
}

/** VLM: deteksi item dan metadata (Gemini Flash). */
export interface Tagger {
  tagItem(image: ImageInput): Promise<Billed<ItemTags>>;
  detectOutfit(image: ImageInput): Promise<Billed<DetectedItem[]>>;
}

/** Segmentasi, matting, embedding (Modal: SAM 3, BiRefNet/BEN v2, SigLIP2). */
export interface Vision {
  /** Pilih satu item dari foto yang ramai / dipakai orang. */
  segment(image: ImageInput, label: string): Promise<Billed<ImageOutput>>;
  /** Hapus latar → PNG transparan. */
  matte(image: ImageInput): Promise<Billed<ImageOutput>>;
  /** Embedding gambar item. `tags` dipakai adapter mock. */
  embedImage(image: ImageInput, tags: ItemTags): Promise<Billed<number[]>>;
  /** Embedding teks (pencarian). */
  embedText(text: string): Promise<Billed<number[]>>;
  /** Susun kolase referensi per slot (opsional; null bila tidak didukung). */
  collage(images: ImageInput[]): Promise<Billed<ImageOutput> | null>;
}

export class SafetyBlockedError extends Error {
  constructor(message = "Ditolak filter keamanan") {
    super(message);
    this.name = "SafetyBlockedError";
  }
}

export interface TryOnRequest {
  avatar: ImageInput;
  /** Kolase item (atau beberapa gambar item bila kolase tidak tersedia) */
  references: ImageInput[];
  items: Array<{ category: Category; name: string; colors: Color[]; pattern: Pattern }>;
  prompt: string;
  /** Untuk mode mock: tidak dipakai vendor asli */
  hijab: boolean;
}

/** Generatif: try-on (GPT Image 2.5 via fal) dan avatar kanonik. */
export interface ImageGenerator {
  readonly name: string;
  tryOn(req: TryOnRequest): Promise<Billed<ImageOutput>>;
  avatar(photo: ImageInput): Promise<Billed<ImageOutput>>;
}

export interface StylistTools {
  searchWardrobe(query: string, category?: Category): Promise<Array<{ id: string; summary: string }>>;
  searchCatalog(query: string, category?: Category): Promise<Array<{ id: string; summary: string }>>;
}

export interface StylistTurn {
  role: "user" | "assistant";
  content: string;
}

/** LLM hemat dengan tool calling. */
export interface StylistLLM {
  reply(
    history: StylistTurn[],
    tools: StylistTools,
    context: { name: string; wardrobeCount: number },
  ): Promise<Billed<{ text: string; itemIds: string[] }>>;
}

export interface AiProviders {
  mode: "mock" | "live";
  tagger: Tagger;
  vision: Vision;
  /** Utama: GPT Image 2.5 */
  generator: ImageGenerator;
  /** Cadangan saat ditolak filter keamanan: Nano Banana 2 */
  fallbackGenerator: ImageGenerator;
  stylist: StylistLLM;
}
