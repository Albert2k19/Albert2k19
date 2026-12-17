import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Category, Occasion, TryOnDTO } from "@moodis/shared";
import { api } from "@/lib/api";

export const qk = {
  me: ["me"] as const,
  items: (c?: Category) => ["items", c ?? "all"] as const,
  item: (id: string) => ["item", id] as const,
  inspo: (o?: Occasion) => ["inspo", o ?? "all"] as const,
  tryon: (id: string) => ["tryon", id] as const,
  tryons: ["tryons"] as const,
  stylist: ["stylist"] as const,
  planner: ["planner"] as const,
  referral: ["referral"] as const,
};

export function useMe(enabled = true) {
  return useQuery({ queryKey: qk.me, queryFn: api.me, enabled });
}

export function useItems(category?: Category) {
  return useQuery({
    queryKey: qk.items(category),
    queryFn: () => api.items(category),
    select: (d) => d.items,
    // Item baru diproses di latar; segarkan otomatis selama ada yang "Memproses"
    refetchInterval: (q) => (q.state.data?.items.some((i) => i.status === "processing") ? 2000 : false),
  });
}

export function useTryon(id: string) {
  return useQuery({
    queryKey: qk.tryon(id),
    queryFn: () => api.tryOnGet(id),
    refetchInterval: (q) => {
      const s = (q.state.data as TryOnDTO | undefined)?.status;
      return s === "queued" || s === "processing" ? 1500 : false;
    },
  });
}

/** Invalidasi data yang terpengaruh kuota/lemari. */
export function useRefreshAll() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: qk.me });
    void qc.invalidateQueries({ queryKey: ["items"] });
  };
}

export function useAddItems() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: async ({ photos, galleryScanId }: { photos: string[]; galleryScanId?: string }) => {
      const added = [];
      for (const p of photos) added.push((await api.addItem(p, galleryScanId)).item);
      return added;
    },
    onSettled: refresh,
  });
}
