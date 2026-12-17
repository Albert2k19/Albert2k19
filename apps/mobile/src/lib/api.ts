/**
 * Klien API Moodis bertipe (DTO dari @moodis/shared).
 */
import type {
  ErrorCode,
  InspoCardDTO,
  ItemDTO,
  MeDTO,
  Occasion,
  OutfitDTO,
  PlannerDayDTO,
  ReferralDTO,
  ScanResultDTO,
  StylistMessageDTO,
  Style,
  TryOnDTO,
  Category,
  Color,
  Pattern,
} from "@moodis/shared";
import { authHeaders } from "./auth-client";
import { API_URL } from "./config";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | "NETWORK",
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
      headers: {
        ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
        ...(await authHeaders()),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      credentials: "omit",
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Tidak bisa terhubung ke server. Periksa koneksi internet.");
  }
  const text = await res.text();
  const json = text ? (JSON.parse(text) as unknown) : null;
  if (!res.ok) {
    const err = (json as { error?: { code: ErrorCode; message: string } } | null)?.error;
    throw new ApiError(res.status, err?.code ?? "INTERNAL", err?.message ?? `Kesalahan ${res.status}`);
  }
  return json as T;
}

export interface ItemPatch {
  name?: string;
  category?: Category;
  colors?: Color[];
  pattern?: Pattern;
  occasions?: Occasion[];
  styles?: Style[];
}

export const api = {
  me: () => request<MeDTO>("/v1/me"),
  consent: () => request<{ ok: true }>("/v1/me/consent", { body: { photoProcessing: true, ageConfirmed: true } }),
  registerDevice: (deviceId: string, pushToken?: string) =>
    request<{ bound: boolean }>("/v1/me/device", { body: { deviceId, pushToken } }),
  deletePhotos: () => request<{ ok: true }>("/v1/me/photos", { method: "DELETE" }),
  deleteAccount: () => request<{ ok: true }>("/v1/me", { method: "DELETE" }),

  createAvatar: (photo: string) => request<{ ok: true }>("/v1/avatar", { body: { photo } }),
  deleteAvatar: () => request<{ ok: true }>("/v1/avatar", { method: "DELETE" }),

  items: (category?: Category) => request<{ items: ItemDTO[] }>(`/v1/items${category ? `?category=${category}` : ""}`),
  item: (id: string) => request<{ item: ItemDTO }>(`/v1/items/${encodeURIComponent(id)}`),
  addItem: (photo: string, galleryScanId?: string) => request<{ item: ItemDTO }>("/v1/items", { body: { photo, galleryScanId } }),
  startGalleryScan: (count: number) => request<{ scanId: string; maxPhotos: number }>("/v1/gallery-scans", { body: { count } }),
  updateItem: (id: string, patch: ItemPatch) => request<{ item: ItemDTO }>(`/v1/items/${encodeURIComponent(id)}`, { method: "PATCH", body: patch }),
  deleteItem: (id: string) => request<{ ok: true }>(`/v1/items/${encodeURIComponent(id)}`, { method: "DELETE" }),
  searchCatalog: (q: string, category?: Category) =>
    request<{ items: ItemDTO[] }>(`/v1/catalog/search?q=${encodeURIComponent(q)}${category ? `&category=${category}` : ""}`),

  inspo: (occasion?: Occasion) => request<{ cards: InspoCardDTO[]; savedIds: string[] }>(`/v1/inspo${occasion ? `?occasion=${occasion}` : ""}`),
  toggleSaveInspo: (id: string) => request<{ saved: boolean }>(`/v1/inspo/${encodeURIComponent(id)}/save`, { method: "POST" }),

  scan: (screenshot: string) => request<ScanResultDTO>("/v1/scan", { body: { screenshot } }),
  generateOutfits: (body: { anchorItemId?: string; occasion: Occasion; style: Style; wardrobeOnly: boolean }) =>
    request<{ outfits: OutfitDTO[] }>("/v1/outfits/generate", { body }),

  tryOn: (body: { itemIds: string[]; avatar?: "self" | "moodis"; occasion?: Occasion }) => request<TryOnDTO>("/v1/tryon", { body }),
  tryOnGet: (id: string) => request<TryOnDTO>(`/v1/tryon/${encodeURIComponent(id)}`),
  tryOnRetry: (id: string, reason?: string) => request<TryOnDTO>(`/v1/tryon/${encodeURIComponent(id)}/retry`, { body: { reason } }),
  tryOnHistory: () => request<{ tryons: TryOnDTO[] }>("/v1/tryon"),

  stylistMessages: () => request<{ messages: StylistMessageDTO[] }>("/v1/stylist/messages"),
  stylistSend: (message: string) => request<{ messages: StylistMessageDTO[] }>("/v1/stylist/messages", { body: { message } }),

  planner: () => request<{ days: PlannerDayDTO[] }>("/v1/planner"),
  plannerUpsert: (body: { date: string; title: string; occasion: Occasion; note?: string }) =>
    request<{ days: PlannerDayDTO[] }>("/v1/planner", { method: "PUT", body }),
  plannerDelete: (date: string) => request<{ ok: true }>(`/v1/planner/${date}`, { method: "DELETE" }),
  plannerSuggest: (date: string) => request<{ days: PlannerDayDTO[] }>("/v1/planner/suggest", { body: { date } }),

  referral: () => request<ReferralDTO>("/v1/referral"),
  redeem: (code: string, deviceId: string) => request<{ bonusTryons: number }>("/v1/referral/redeem", { body: { code, deviceId } }),
  payout: (ewallet: "gopay" | "ovo" | "dana" | "shopeepay", accountNumber: string) =>
    request<{ id: string; amountIdr: number }>("/v1/referral/payout", { body: { ewallet, accountNumber } }),
};

/** Tambahkan penanda penempatan ke link beli (dicatat di go.moodis.id). */
export function buyLink(item: Pick<ItemDTO, "buyUrl">, placement: string, userRef?: string): string | null {
  if (!item.buyUrl) return null;
  const u = new URL(item.buyUrl);
  u.searchParams.set("p", placement);
  if (userRef) u.searchParams.set("r", userRef);
  return u.toString();
}
