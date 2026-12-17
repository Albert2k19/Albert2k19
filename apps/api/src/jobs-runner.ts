import type { Deps } from "./deps";
import type { Job } from "./jobs";
import { runCreateAvatar } from "./services/avatar";
import { syncCatalog } from "./services/catalog";
import { processItem } from "./services/items";
import { runTryon } from "./services/tryon";

export async function runJob(deps: Deps, job: Job): Promise<void> {
  switch (job.type) {
    case "process_item":
      return processItem(deps, job.itemId);
    case "create_avatar":
      return runCreateAvatar(deps, job.userId);
    case "tryon":
      return runTryon(deps, job.tryonId);
    case "sync_catalog":
      await syncCatalog(deps);
      return;
  }
}

/** Antrean inline untuk dev/tes. `async: true` mensimulasikan pemrosesan latar. */
export class InlineJobQueue {
  private deps: Deps | null = null;
  readonly pending = new Set<Promise<void>>();
  constructor(private readonly opts: { async?: boolean; delayMs?: number } = {}) {}
  attach(deps: Deps) {
    this.deps = deps;
  }
  async enqueue(job: Job) {
    if (!this.deps) throw new Error("InlineJobQueue belum di-attach");
    const deps = this.deps;
    if (!this.opts.async) return runJob(deps, job);
    const p = new Promise<void>((resolve) => setTimeout(resolve, this.opts.delayMs ?? 800))
      .then(() => runJob(deps, job))
      .catch((e) => console.error("[job]", job, e))
      .finally(() => this.pending.delete(p));
    this.pending.add(p);
  }
  async drain() {
    while (this.pending.size) await Promise.all([...this.pending]);
  }
}
