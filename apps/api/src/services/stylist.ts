/** AI stylist: LLM hemat dengan tool calling ke lemari & katalog. */
import { asc, desc, eq } from "drizzle-orm";
import { CATEGORY_LABEL, isCategory, type StylistMessageDTO } from "@moodis/shared";
import { stylistMessages } from "../db/schema";
import { newId } from "../lib/ids";
import type { Deps } from "../deps";
import type { StylistTools } from "../ai/types";
import { getItemsByIds, searchSimilar, toItemDTOs, type ItemRow } from "./items";
import { tracked } from "./ledger";
import { ensureProfile, getUser } from "./profile";
import { COUNTER, consumeDaily, wardrobeCount } from "./quota";

type MsgRow = typeof stylistMessages.$inferSelect;

function summary(r: ItemRow): string {
  const cat = isCategory(r.category) ? CATEGORY_LABEL[r.category].toLowerCase() : r.category;
  const price = r.priceIdr ? `, Rp${r.priceIdr.toLocaleString("id-ID")}` : "";
  return `${r.name} (${cat} ${r.colors.join("/")}${price})`;
}

async function toDTO(deps: Deps, userId: string, m: MsgRow): Promise<StylistMessageDTO> {
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    items: await toItemDTOs(deps, await getItemsByIds(deps, userId, m.itemIds)),
    createdAt: m.createdAt.toISOString(),
  };
}

export async function listMessages(deps: Deps, userId: string): Promise<StylistMessageDTO[]> {
  const rows = await deps.db
    .select()
    .from(stylistMessages)
    .where(eq(stylistMessages.userId, userId))
    .orderBy(desc(stylistMessages.createdAt))
    .limit(50);
  return Promise.all(rows.reverse().map((m) => toDTO(deps, userId, m)));
}

export async function sendMessage(deps: Deps, userId: string, text: string): Promise<StylistMessageDTO[]> {
  const profile = await ensureProfile(deps, userId);
  await consumeDaily(deps, profile, COUNTER.stylist);
  const u = await getUser(deps, userId);

  const now = deps.now();
  const userMsg: MsgRow = { id: newId("msg"), userId, role: "user", content: text, itemIds: [], createdAt: now };
  await deps.db.insert(stylistMessages).values(userMsg);

  const history = await deps.db
    .select()
    .from(stylistMessages)
    .where(eq(stylistMessages.userId, userId))
    .orderBy(asc(stylistMessages.createdAt))
    .limit(200);

  const tools: StylistTools = {
    searchWardrobe: async (query, category) => {
      const emb = await deps.ai.vision.embedText(query);
      const rows = await searchSimilar(deps, { embedding: emb.value, scope: { kind: "wardrobe", userId }, category, limit: 5 });
      return rows.map((r) => ({ id: r.id, summary: summary(r) }));
    },
    searchCatalog: async (query, category) => {
      const emb = await deps.ai.vision.embedText(query);
      const rows = await searchSimilar(deps, { embedding: emb.value, scope: { kind: "catalog" }, category, limit: 5 });
      return rows.map((r) => ({ id: r.id, summary: summary(r) }));
    },
  };

  const owned = await wardrobeCount(deps.db, userId);
  const reply = await tracked(deps, userId, "stylist", () =>
    deps.ai.stylist.reply(
      history.map((h) => ({ role: h.role, content: h.content })),
      tools,
      { name: u.name.split(" ")[0] || "kamu", wardrobeCount: owned },
    ),
  ).catch(() => ({ text: "Maaf, stylist sedang sibuk. Coba lagi sebentar lagi ya.", itemIds: [] as string[] }));

  const assistant: MsgRow = {
    id: newId("msg"),
    userId,
    role: "assistant",
    content: reply.text,
    itemIds: reply.itemIds,
    createdAt: new Date(now.getTime() + 1),
  };
  await deps.db.insert(stylistMessages).values(assistant);
  return Promise.all([toDTO(deps, userId, userMsg), toDTO(deps, userId, assistant)]);
}
