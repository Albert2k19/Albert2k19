import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { OCCASION_LABEL, formatRupiahShort, type InspoCardDTO, type Occasion } from "@moodis/shared";
import { Header } from "@/components/Header";
import { Icon } from "@/components/Icon";
import { Button, Chip, ChipRow, Empty, ErrorBox, H2, Loading, Screen, Small, Thumb } from "@/components/ui";
import { qk, useMe } from "@/hooks/queries";
import { api, ApiError } from "@/lib/api";
import { dedupeByCategory } from "@/lib/outfit";
import { colors, radius } from "@/lib/theme";

const FILTERS: Array<Occasion | undefined> = [undefined, "ngantor", "kondangan", "kampus", "lebaran", "kasual", "hangout"];

/** Inspo lokal (slide 8): kartu outfit per acara Indonesia. "Coba" langsung memakaikannya ke avatar. */
export default function Inspo() {
  const [occasion, setOccasion] = useState<Occasion | undefined>();
  const q = useQuery({ queryKey: qk.inspo(occasion), queryFn: () => api.inspo(occasion) });

  return (
    <Screen>
      <Header title="Inspo" right={<Icon name="search" />} />
      <ChipRow>
        {FILTERS.map((o) => (
          <Chip key={o ?? "all"} label={o ? OCCASION_LABEL[o] : "Semua"} active={occasion === o} onPress={() => setOccasion(o)} />
        ))}
      </ChipRow>
      {q.isPending ? (
        <Loading />
      ) : q.error ? (
        <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} />
      ) : q.data.cards.length === 0 ? (
        <Empty title="Belum ada inspo" body="Inspo untuk acara ini sedang dikurasi." />
      ) : (
        q.data.cards.map((card) => <InspoCard key={card.id} card={card} saved={q.data.savedIds.includes(card.id)} />)
      )}
    </Screen>
  );
}

function InspoCard({ card, saved }: { card: InspoCardDTO; saved: boolean }) {
  const qc = useQueryClient();
  const me = useMe();
  const [error, setError] = useState<string | null>(null);
  const hasAvatar = me.data?.avatar.status === "ready";

  const tryOn = useMutation({
    mutationFn: () =>
      api.tryOn({
        itemIds: dedupeByCategory(card),
        avatar: hasAvatar ? "self" : "moodis",
        occasion: card.occasion,
      }),
    onSuccess: (t) => {
      void qc.invalidateQueries({ queryKey: qk.me });
      router.push(`/tryon/${t.id}`);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === "QUOTA_EXCEEDED") router.push("/moodis-plus");
      else setError(e.message);
    },
  });
  const save = useMutation({
    mutationFn: () => api.toggleSaveInspo(card.id),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["inspo"] }),
  });

  const [hero, ...rest] = card.items;
  return (
    <Pressable onPress={() => router.push(`/inspo/${card.id}`)} style={styles.card} accessibilityLabel={card.title}>
      <View>
        <H2>{card.title}</H2>
        <Small>
          {card.itemCount} item, mulai {formatRupiahShort(card.minPriceIdr)}
        </Small>
      </View>
      <View style={styles.collage}>
        <View style={styles.polaroid}>
          <Thumb uri={hero?.cutoutUrl ?? null} size="100%" style={{ flex: 1, backgroundColor: colors.ivory }} />
        </View>
        <View style={styles.grid}>
          {rest.slice(0, 4).map((it) => (
            <Thumb key={it.id} uri={it.cutoutUrl} size={64} style={{ backgroundColor: "transparent" }} />
          ))}
        </View>
      </View>
      {error ? <Small style={{ color: colors.danger }}>{error}</Small> : null}
      <View style={styles.actions}>
        <Button small icon="sparkle" label={hasAvatar ? "Coba" : "Coba di avatar Moodis"} onPress={() => tryOn.mutate()} loading={tryOn.isPending} />
        <Button small variant="light" label="Ubah" onPress={() => router.push({ pathname: "/buat-outfit", params: { anchor: hero?.id ?? "", occasion: card.occasion } })} />
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => save.mutate()} accessibilityLabel={saved ? "Hapus dari simpanan" : "Simpan"} hitSlop={10}>
          <Icon name={saved ? "bookmarkFilled" : "bookmark"} />
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.linen, borderRadius: radius.lg, padding: 16, gap: 12 },
  collage: { flexDirection: "row", gap: 10, minHeight: 190 },
  polaroid: { width: "48%", aspectRatio: 3 / 4, backgroundColor: colors.white, padding: 6, borderRadius: 6, transform: [{ rotate: "-3deg" }] },
  grid: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 6, alignContent: "center", justifyContent: "center" },
  actions: { flexDirection: "row", alignItems: "center", gap: 8 },
});
