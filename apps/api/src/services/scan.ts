/**
 * Scan outfit (slide 9): kirim screenshot → AI memisahkan setiap item,
 * mengecek lemari, lalu mencari yang mirip di katalog.
 */
import { eq } from "drizzle-orm";
import type { ScanResultDTO } from "@moodis/shared";
import { scans } from "../db/schema";
import { extFor, type Blobish } from "../lib/dataurl";
import { newId } from "../lib/ids";
import { notFound } from "../lib/errors";
import { tagsToText } from "../ai/mock";
import type { Deps } from "../deps";
import { searchSimilar, toItemDTO, toItemDTOs, getItemsByIds } from "./items";
import { tracked } from "./ledger";
import { ensureProfile, requireConsent } from "./profile";
import { COUNTER, consumeDaily } from "./quota";

/** Jarak kosinus maksimum agar item lemari dianggap "sudah punya". */
export const WARDROBE_MATCH_MAX_DISTANCE = 0.18;

interface StoredDetection {
  label: string;
  category: ScanResultDTO["detected"][number]["category"];
  colors: ScanResultDTO["detected"][number]["colors"];
  inWardrobeId: string | null;
  similarIds: string[];
}

export async function scanScreenshot(deps: Deps, userId: string, image: Blobish): Promise<ScanResultDTO> {
  const profile = await ensureProfile(deps, userId);
  requireConsent(profile);
  await consumeDaily(deps, profile, COUNTER.scanOutfit);

  const id = newId("scn");
  const key = `u/${userId}/scans/${id}.${extFor(image.mime)}`;
  await deps.blob.put(key, image.bytes, image.mime);
  const input = { ...image, url: (await deps.media.url(key))! };

  const detected = await tracked(deps, userId, "scan_detect", () => deps.ai.tagger.detectOutfit(input), { scanId: id });
  const stored: StoredDetection[] = [];
  for (const d of detected) {
    const query = await tracked(deps, userId, "embedding", () => deps.ai.vision.embedText(tagsToText(d)));
    const [own] = await searchSimilar(deps, { embedding: query, scope: { kind: "wardrobe", userId }, category: d.category, limit: 1 });
    const similar = await searchSimilar(deps, { embedding: query, scope: { kind: "catalog" }, category: d.category, limit: 3 });
    stored.push({
      label: d.name,
      category: d.category,
      colors: d.colors,
      inWardrobeId: own && own.distance <= WARDROBE_MATCH_MAX_DISTANCE ? own.id : null,
      similarIds: similar.map((s) => s.id),
    });
  }
  await deps.db.insert(scans).values({ id, userId, screenshotKey: key, result: stored, createdAt: deps.now() });
  return hydrateScan(deps, userId, id, key, stored);
}

async function hydrateScan(deps: Deps, userId: string, id: string, key: string | null, stored: StoredDetection[]): Promise<ScanResultDTO> {
  return {
    id,
    screenshotUrl: await deps.media.url(key),
    detected: await Promise.all(
      stored.map(async (s) => {
        const [own] = s.inWardrobeId ? await getItemsByIds(deps, userId, [s.inWardrobeId]) : [];
        return {
          label: s.label,
          category: s.category,
          colors: s.colors,
          inWardrobe: own ? await toItemDTO(deps, own) : null,
          similar: await toItemDTOs(deps, await getItemsByIds(deps, userId, s.similarIds)),
        };
      }),
    ),
  };
}

export async function getScan(deps: Deps, userId: string, scanId: string): Promise<ScanResultDTO> {
  const row = await deps.db.query.scans.findFirst({ where: eq(scans.id, scanId) });
  if (!row || row.userId !== userId) throw notFound("Scan");
  return hydrateScan(deps, userId, row.id, row.screenshotKey, row.result as StoredDetection[]);
}
