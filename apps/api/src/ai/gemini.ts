/**
 * Adapter Gemini API (tagging gambar & AI stylist). REST tanpa SDK agar ringan di Workers.
 */
import {
  CATEGORIES,
  COLORS,
  OCCASIONS,
  PATTERNS,
  STYLES,
  isCategory,
  isColor,
  isOccasion,
  isPattern,
  isStyle,
  type Category,
} from "@moodis/shared";
import { toBase64 } from "../lib/dataurl";
import { geminiCostUsd } from "./costs";
import type {
  Billed,
  DetectedItem,
  ImageInput,
  ItemTags,
  StylistLLM,
  StylistTools,
  StylistTurn,
  Tagger,
} from "./types";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

interface GeminiPart {
  text?: string;
  inline_data?: { mime_type: string; data: string };
  functionCall?: { name: string; args?: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
}
interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}
interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: GeminiPart[] }; finishReason?: string }>;
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  promptFeedback?: { blockReason?: string };
}

export class GeminiClient {
  constructor(
    private readonly apiKey: string,
    readonly model: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async generate(body: Record<string, unknown>): Promise<{ res: GeminiResponse; costUsd: number }> {
    const r = await this.fetchImpl(`${ENDPOINT}/${encodeURIComponent(this.model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      throw new Error(`Gemini ${r.status}: ${(await r.text()).slice(0, 300)}`);
    }
    const res = (await r.json()) as GeminiResponse;
    const usage = res.usageMetadata ?? {};
    return { res, costUsd: geminiCostUsd(usage.promptTokenCount ?? 0, usage.candidatesTokenCount ?? 0) };
  }
}

function firstText(res: GeminiResponse): string {
  const parts = res.candidates?.[0]?.content?.parts ?? [];
  const text = parts.map((p) => p.text ?? "").join("");
  if (!text) throw new Error(`Gemini tidak mengembalikan teks (${res.promptFeedback?.blockReason ?? res.candidates?.[0]?.finishReason ?? "kosong"})`);
  return text;
}

const tagSchema = {
  type: "OBJECT",
  properties: {
    name: { type: "STRING", description: "Nama singkat item dalam Bahasa Indonesia, maks 4 kata, mis. 'Blouse linen sage'" },
    category: { type: "STRING", enum: [...CATEGORIES] },
    colors: { type: "ARRAY", items: { type: "STRING", enum: [...COLORS] } },
    pattern: { type: "STRING", enum: [...PATTERNS] },
    occasions: { type: "ARRAY", items: { type: "STRING", enum: [...OCCASIONS] } },
    styles: { type: "ARRAY", items: { type: "STRING", enum: [...STYLES] } },
  },
  required: ["name", "category", "colors", "pattern", "occasions", "styles"],
};

const TAXONOMY_HINT =
  "Gunakan taksonomi Indonesia. Kenali busana lokal dengan benar: batik (motif parang, kawung, mega mendung → pattern 'batik'), kebaya (category 'atasan' atau 'dress'), " +
  "tenun/lurik, busana muslim (gamis → 'dress', hijab/pashmina/bergo → 'hijab', style 'modest'). Acara: kondangan = pesta pernikahan, ngantor = kerja kantor, kampus = kuliah.";

export function normalizeTags(raw: Record<string, unknown>): Omit<ItemTags, "background"> {
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const category = isCategory(raw.category) ? raw.category : "atasan";
  const colors = arr(raw.colors).filter(isColor).slice(0, 4);
  return {
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 80) : "Item baru",
    category,
    colors: colors.length ? colors : ["multi"],
    pattern: isPattern(raw.pattern) ? raw.pattern : "polos",
    occasions: [...new Set(arr(raw.occasions).filter(isOccasion))],
    styles: [...new Set(arr(raw.styles).filter(isStyle))],
  };
}

function imagePart(image: ImageInput): GeminiPart {
  return { inline_data: { mime_type: image.mime, data: toBase64(image.bytes) } };
}

export class GeminiTagger implements Tagger {
  constructor(private readonly client: GeminiClient) {}

  async tagItem(image: ImageInput): Promise<Billed<ItemTags>> {
    const { res, costUsd } = await this.client.generate({
      contents: [
        {
          role: "user",
          parts: [
            {
              text:
                "Kamu adalah penanda katalog fashion. Identifikasi SATU item pakaian utama di foto ini dan isi metadata. " +
                "Isi juga 'background': 'plain' jika item di latar polos/flatlay, 'worn' jika sedang dipakai orang atau latar ramai. " +
                TAXONOMY_HINT,
            },
            imagePart(image),
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: {
          ...tagSchema,
          properties: { ...tagSchema.properties, background: { type: "STRING", enum: ["plain", "worn"] } },
          required: [...tagSchema.required, "background"],
        },
        temperature: 0.1,
      },
    });
    const raw = JSON.parse(firstText(res)) as Record<string, unknown>;
    return {
      value: { ...normalizeTags(raw), background: raw.background === "worn" ? "worn" : "plain" },
      provider: "google",
      model: this.client.model,
      costUsd,
    };
  }

  async detectOutfit(image: ImageInput): Promise<Billed<DetectedItem[]>> {
    const { res, costUsd } = await this.client.generate({
      contents: [
        {
          role: "user",
          parts: [
            {
              text:
                "Ini screenshot outfit dari TikTok/Instagram/Pinterest. Deteksi SETIAP item fashion yang dipakai (hijab, atasan, outer, bawahan, dress, sepatu, tas, aksesoris). " +
                "Untuk tiap item beri metadata dan kotak [x,y,w,h] relatif 0..1. Abaikan teks/UI aplikasi. " +
                TAXONOMY_HINT,
            },
            imagePart(image),
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "ARRAY",
          items: {
            ...tagSchema,
            properties: { ...tagSchema.properties, box: { type: "ARRAY", items: { type: "NUMBER" } } },
          },
        },
        temperature: 0.1,
      },
    });
    const raw = JSON.parse(firstText(res)) as Array<Record<string, unknown>>;
    const value: DetectedItem[] = (Array.isArray(raw) ? raw : []).slice(0, 8).map((r) => {
      const box = Array.isArray(r.box) && r.box.length === 4 && r.box.every((n) => typeof n === "number")
        ? (r.box.map((n) => Math.max(0, Math.min(1, n as number))) as [number, number, number, number])
        : null;
      return { ...normalizeTags(r), box };
    });
    return { value, provider: "google", model: this.client.model, costUsd };
  }
}

const STYLIST_SYSTEM =
  "Kamu Moodis, stylist pribadi untuk orang Indonesia. Jawab dalam Bahasa Indonesia yang santai dan ringkas (maks 4 kalimat). " +
  "Utamakan item dari lemari pengguna (searchWardrobe); hanya sarankan katalog (searchCatalog) untuk item yang kurang. " +
  "Pertimbangkan acara lokal (kondangan, ngantor, kampus, Lebaran) dan iklim tropis. Sebut item dengan namanya, jangan menampilkan ID. " +
  "Jangan menilai tubuh pengguna. Jika pertanyaan di luar fashion, arahkan kembali dengan sopan.";

const STYLIST_TOOLS = [
  {
    functionDeclarations: [
      {
        name: "searchWardrobe",
        description: "Cari item di lemari pengguna",
        parameters: {
          type: "OBJECT",
          properties: {
            query: { type: "STRING", description: "Deskripsi item, mis. 'atasan sage untuk ngantor'" },
            category: { type: "STRING", enum: [...CATEGORIES] },
          },
          required: ["query"],
        },
      },
      {
        name: "searchCatalog",
        description: "Cari produk yang bisa dibeli (Shopee dan brand lokal)",
        parameters: {
          type: "OBJECT",
          properties: {
            query: { type: "STRING" },
            category: { type: "STRING", enum: [...CATEGORIES] },
          },
          required: ["query"],
        },
      },
    ],
  },
];

export class GeminiStylist implements StylistLLM {
  constructor(private readonly client: GeminiClient) {}

  async reply(
    history: StylistTurn[],
    tools: StylistTools,
    context: { name: string; wardrobeCount: number },
  ): Promise<Billed<{ text: string; itemIds: string[] }>> {
    const contents: GeminiContent[] = history.slice(-12).map((t) => ({
      role: t.role === "assistant" ? "model" : "user",
      parts: [{ text: t.content }],
    }));
    const itemIds = new Set<string>();
    let totalCost = 0;

    for (let step = 0; step < 4; step++) {
      const { res, costUsd } = await this.client.generate({
        systemInstruction: {
          parts: [{ text: `${STYLIST_SYSTEM} Nama pengguna: ${context.name}. Isi lemari: ${context.wardrobeCount} item.` }],
        },
        contents,
        tools: STYLIST_TOOLS,
        generationConfig: { temperature: 0.6, maxOutputTokens: 400 },
      });
      totalCost += costUsd;
      const parts = res.candidates?.[0]?.content?.parts ?? [];
      const calls = parts.filter((p) => p.functionCall);
      if (calls.length === 0 || step === 3) {
        const text = parts.map((p) => p.text ?? "").join("").trim() || "Maaf, aku belum bisa menjawab itu. Coba tanyakan dengan cara lain ya.";
        return {
          value: { text, itemIds: [...itemIds].slice(0, 6) },
          provider: "google",
          model: this.client.model,
          costUsd: totalCost,
        };
      }
      contents.push({ role: "model", parts: calls });
      const responses: GeminiPart[] = [];
      for (const call of calls) {
        const fc = call.functionCall!;
        const args = fc.args ?? {};
        const query = typeof args.query === "string" ? args.query : "";
        const category: Category | undefined = isCategory(args.category) ? args.category : undefined;
        const results =
          fc.name === "searchCatalog"
            ? await tools.searchCatalog(query, category)
            : await tools.searchWardrobe(query, category);
        for (const r of results.slice(0, 3)) itemIds.add(r.id);
        responses.push({ functionResponse: { name: fc.name, response: { results } } });
      }
      contents.push({ role: "user", parts: responses });
    }
    throw new Error("unreachable");
  }
}
