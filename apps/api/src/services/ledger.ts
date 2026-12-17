import { newId } from "../lib/ids";
import { aiLedger } from "../db/schema";
import type { Billed } from "../ai/types";
import type { Deps } from "../deps";

/** Setiap panggilan AI dicatat biayanya (slide 12 & 15). */
export async function record(
  deps: Deps,
  entry: { userId: string | null; task: string; provider: string; model: string; costUsd: number; ok: boolean; meta?: Record<string, unknown> },
) {
  await deps.db.insert(aiLedger).values({
    id: newId("led"),
    userId: entry.userId,
    task: entry.task,
    provider: entry.provider,
    model: entry.model,
    costUsd: entry.costUsd,
    ok: entry.ok,
    meta: entry.meta ?? null,
    createdAt: deps.now(),
  });
}

/** Jalankan panggilan AI dan catat hasilnya, baik berhasil maupun gagal. */
export async function tracked<T>(
  deps: Deps,
  userId: string | null,
  task: string,
  call: () => Promise<Billed<T>>,
  meta?: Record<string, unknown>,
): Promise<T> {
  try {
    const res = await call();
    await record(deps, { userId, task, provider: res.provider, model: res.model, costUsd: res.costUsd, ok: true, meta });
    return res.value;
  } catch (e) {
    await record(deps, {
      userId,
      task,
      provider: "unknown",
      model: "unknown",
      costUsd: 0,
      ok: false,
      meta: { ...meta, error: e instanceof Error ? e.message.slice(0, 300) : String(e) },
    });
    throw e;
  }
}
