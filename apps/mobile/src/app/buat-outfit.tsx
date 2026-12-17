import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import {
  OCCASIONS,
  OCCASION_LABEL,
  STYLES,
  STYLE_LABEL,
  formatRupiah,
  isOccasion,
  type ItemDTO,
  type Occasion,
  type OutfitDTO,
  type Style,
} from "@moodis/shared";
import { Header } from "@/components/Header";
import { Badge, Body, Button, Card, Chip, ChipRow, Empty, ErrorBox, H2, Screen, Small, Thumb, Toggle } from "@/components/ui";
import { qk, useItems, useMe } from "@/hooks/queries";
import { api, ApiError } from "@/lib/api";
import { dedupeByCategory } from "@/lib/outfit";
import { colors, fonts, radius } from "@/lib/theme";

/** Buat outfit (slide 9): mulai dari item, pilih acara & gaya, 3 outfit dengan skor kecocokan. */
export default function BuatOutfit() {
  const params = useLocalSearchParams<{ anchor?: string; occasion?: string; wardrobeOnly?: string }>();
  const qc = useQueryClient();
  const me = useMe();
  const wardrobe = useItems();
  const [anchor, setAnchor] = useState<string | undefined>(params.anchor || undefined);
  const [occasion, setOccasion] = useState<Occasion>(params.occasion && isOccasion(params.occasion) ? params.occasion : "ngantor");
  const [style, setStyle] = useState<Style>("kasual");
  const [wardrobeOnly, setWardrobeOnly] = useState(params.wardrobeOnly === "1");
  const [error, setError] = useState<string | null>(null);

  // Item awal bisa dari katalog (dari tombol "Ubah" di inspo) — ambil detailnya
  const anchorFromCatalog = useQuery({
    queryKey: qk.item(anchor ?? ""),
    queryFn: () => api.item(anchor ?? ""),
    enabled: Boolean(anchor) && !wardrobe.data?.some((i) => i.id === anchor),
    select: (d) => d.item,
  });

  const gen = useMutation({
    mutationFn: () => api.generateOutfits({ anchorItemId: anchor, occasion, style, wardrobeOnly }),
    onSuccess: () => {
      setError(null);
      void qc.invalidateQueries({ queryKey: qk.me });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === "QUOTA_EXCEEDED") router.push("/moodis-plus");
      setError(e.message);
    },
  });

  const readyItems = (wardrobe.data ?? []).filter((i) => i.status === "ready");
  const anchorItem = readyItems.find((i) => i.id === anchor) ?? anchorFromCatalog.data;
  const pickable: ItemDTO[] = anchorItem && !readyItems.some((i) => i.id === anchorItem.id) ? [anchorItem, ...readyItems] : readyItems;

  return (
    <Screen edges={["top", "bottom"]}>
      <Header title="Buat outfit" back />

      <View style={{ gap: 8 }}>
        <H2>Mulai dari item</H2>
        {pickable.length === 0 ? (
          <Small>Lemarimu masih kosong. Moodis akan menyusun outfit dari katalog.</Small>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {pickable.map((it) => {
              const sel = it.id === anchor;
              return (
                <Pressable
                  key={it.id}
                  accessibilityRole="button"
                  accessibilityLabel={it.name}
                  accessibilityState={{ selected: sel }}
                  onPress={() => setAnchor(sel ? undefined : it.id)}
                  style={[styles.pick, sel && styles.pickSel]}
                >
                  <Thumb uri={it.cutoutUrl ?? it.imageUrl} size={68} />
                </Pressable>
              );
            })}
          </ScrollView>
        )}
        <Small>{anchorItem ? `Dipilih: ${anchorItem.name}` : "Opsional. Ketuk item untuk menjadikannya pusat outfit."}</Small>
      </View>

      <View style={{ gap: 8 }}>
        <H2>Acara</H2>
        <ChipRow>
          {OCCASIONS.map((o) => (
            <Chip key={o} label={OCCASION_LABEL[o]} active={o === occasion} onPress={() => setOccasion(o)} />
          ))}
        </ChipRow>
      </View>

      <View style={{ gap: 8 }}>
        <H2>Gaya</H2>
        <ChipRow>
          {STYLES.map((s) => (
            <Chip key={s} label={STYLE_LABEL[s]} active={s === style} onPress={() => setStyle(s)} />
          ))}
        </ChipRow>
      </View>

      <View style={styles.toggleRow}>
        <View style={{ flex: 1 }}>
          <Body style={{ fontFamily: fonts.textSemi }}>Lemariku saja</Body>
          <Small>Matikan agar Moodis melengkapi dengan item dari Shopee & brand lokal.</Small>
        </View>
        <Toggle value={wardrobeOnly} onChange={setWardrobeOnly} label="Lemariku saja" />
      </View>

      <Button label="Buatkan 3 outfit" icon="sparkle" loading={gen.isPending} onPress={() => gen.mutate()} />
      {me.data ? (
        <Small style={{ textAlign: "center" }}>
          Sisa hari ini: {Math.max(0, me.data.quota.scanOutfitToday.limit - me.data.quota.scanOutfitToday.used)} dari{" "}
          {me.data.quota.scanOutfitToday.limit}
        </Small>
      ) : null}
      {error ? <ErrorBox message={error} /> : null}

      {gen.data ? (
        gen.data.outfits.length === 0 ? (
          <Empty title="Belum ada outfit" body="Tambah lebih banyak item ke lemari atau matikan 'Lemariku saja'." />
        ) : (
          gen.data.outfits.map((o, i) => <OutfitResult key={o.id} outfit={o} index={i} hasAvatar={me.data?.avatar.status === "ready"} />)
        )
      ) : null}
    </Screen>
  );
}

function OutfitResult({ outfit, index, hasAvatar }: { outfit: OutfitDTO; index: number; hasAvatar: boolean }) {
  const qc = useQueryClient();
  const missing = new Set(outfit.missingItemIds);
  const tryOn = useMutation({
    mutationFn: () => api.tryOn({ itemIds: dedupeByCategory(outfit), avatar: hasAvatar ? "self" : "moodis", occasion: outfit.occasion }),
    onSuccess: (t) => {
      void qc.invalidateQueries({ queryKey: qk.me });
      router.push(`/tryon/${t.id}`);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === "QUOTA_EXCEEDED") router.push("/moodis-plus");
    },
  });

  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <H2 style={{ flex: 1 }}>
          Outfit {index + 1}: {outfit.title}
        </H2>
        <Badge dark label={`Cocok ${outfit.score}`} />
      </View>
      <View style={styles.grid}>
        {outfit.items.map((it) => (
          <Pressable key={it.id} onPress={() => router.push(`/item/${it.id}`)} style={{ width: 76, gap: 2 }}>
            <Thumb uri={it.cutoutUrl ?? it.imageUrl} size={76} style={{ backgroundColor: colors.ivory }} />
            <Small numberOfLines={1}>{missing.has(it.id) ? (it.priceIdr ? formatRupiah(it.priceIdr) : "Katalog") : "Lemarimu"}</Small>
          </Pressable>
        ))}
      </View>
      {outfit.missingItemIds.length ? (
        <Small>
          {outfit.missingItemIds.length} item belum kamu punya · total {formatRupiah(outfit.totalMissingPriceIdr)}
        </Small>
      ) : (
        <Small>Semua item dari lemarimu.</Small>
      )}
      <Button small label={hasAvatar ? "Coba di avatar" : "Coba di avatar Moodis"} loading={tryOn.isPending} onPress={() => tryOn.mutate()} />
      {tryOn.error && !(tryOn.error instanceof ApiError && tryOn.error.code === "QUOTA_EXCEEDED") ? (
        <Small style={{ color: colors.danger }}>{tryOn.error.message}</Small>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  pick: { borderRadius: radius.md, borderWidth: 2, borderColor: "transparent" },
  pickSel: { borderColor: colors.espresso },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.mist, borderRadius: radius.lg, padding: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
