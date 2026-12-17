/** Pekerjaan asinkron (Cloudflare Queues di produksi, inline saat dev/tes). */
export type Job =
  | { type: "process_item"; itemId: string }
  | { type: "create_avatar"; userId: string }
  | { type: "tryon"; tryonId: string }
  | { type: "sync_catalog" };

export interface JobQueue {
  enqueue(job: Job): Promise<void>;
}
