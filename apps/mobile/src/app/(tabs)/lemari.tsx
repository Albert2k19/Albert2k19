import { router } from "expo-router";
import { useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, View } from "react-native";
import { CATEGORY_LABEL, PLAN_LIMITS, type Category } from "@moodis/shared";
import { Header } from "@/components/Header";
import { Icon } from "@/components/Icon";
import { ItemTile } from "@/components/ItemTile";
import { Body, Button, Chip, ChipRow, Empty, ErrorBox, Loading, Screen, Small } from "@/components/ui";
import { useAddItems, useItems, useMe } from "@/hooks/queries";
import { api, ApiError } from "@/lib/api";
import { pickImages } from "@/lib/image";
import { colors, fonts, radius } from "@/lib/theme";

const FILTERS: Array<Category | undefined> = [undefined, "atasan", "bawahan", "dress", "outer", "sepatu", "tas", "hijab", "aksesoris"];

function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

/** Lemari digital (slide 8): foto dipotong rapi & diberi label otomatis, plus pindai galeri. */
export default function Lemari() {
  const [category, setCategory] = useState<Category | undefined>();
  const all = useItems();
  const me = useMe();
  const add = useAddItems();
  const [busy, setBusy] = useState(false);

  const items = (all.data ?? []).filter((i) => !category || i.category === category);
  const countBy = (c?: Category) => (all.data ?? []).filter((i) => !c || i.category === c).length;

  const handleError = (e: unknown) => {
    if (e instanceof ApiError && (e.code === "QUOTA_EXCEEDED" || e.code === "PLAN_REQUIRED")) {
      notify("Batas paket tercapai", e.message);
      router.push("/moodis-plus");
    } else notify("Gagal", e instanceof Error ? e.message : "Terjadi kesalahan");
  };

  const addOne = async (camera: boolean) => {
    try {
      const photos = await pickImages({ camera });
      if (photos.length) await add.mutateAsync({ photos });
    } catch (e) {
      handleError(e);
    }
  };

  const scanGallery = async () => {
    const plan = me.data?.plan ?? "free";
    const limit = PLAN_LIMITS[plan].galleryPhotosPerScan;
    try {
      setBusy(true);
      const photos = await pickImages({ multiple: true, limit });
      if (!photos.length) return;
      const session = await api.startGalleryScan(photos.length);
      await add.mutateAsync({ photos, galleryScanId: session.scanId });
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(false);
    }
  };

  const quota = me.data?.quota;
  const galleryUsed = quota && quota.galleryScans.limit !== null && quota.galleryScans.used >= quota.galleryScans.limit;

  return (
    <Screen>
      <Header title="Lemari" right={<Button small icon="plus" label="Tambah" onPress={() => void addOne(false)} loading={add.isPending && !busy} />} />

      <Pressable style={styles.scan} onPress={() => void scanGallery()} disabled={busy} accessibilityLabel="Pindai galeri">
        <View style={styles.scanIcon}>
          <Icon name="camera" color={colors.ivory} />
        </View>
        <View style={{ flex: 1 }}>
          <Body style={{ fontFamily: fonts.textSemi }}>{busy ? "Memindai…" : "Pindai galeri"}</Body>
          <Small>
            {galleryUsed
              ? "Jatah pindai gratis sudah terpakai. Moodis+ bisa memindai kapan saja."
              : "Temukan baju dari foto-fotomu dan masukkan ke lemari otomatis."}
          </Small>
        </View>
      </Pressable>

      <ChipRow>
        {FILTERS.map((c) => (
          <Chip key={c ?? "all"} label={`${c ? CATEGORY_LABEL[c] : "Semua"} ${countBy(c)}`} active={category === c} onPress={() => setCategory(c)} />
        ))}
      </ChipRow>

      {quota && quota.wardrobe.limit !== null ? (
        <Small>
          {quota.wardrobe.count} dari {quota.wardrobe.limit} item (paket gratis)
        </Small>
      ) : null}

      {all.isPending ? (
        <Loading />
      ) : all.error ? (
        <ErrorBox message={all.error.message} onRetry={() => void all.refetch()} />
      ) : items.length === 0 ? (
        <Empty
          title="Lemarimu masih kosong"
          body="Foto baju di latar polos, atau pindai galeri. Moodis memotong dan memberi label otomatis."
          action={<Button small icon="camera" label="Foto baju" onPress={() => void addOne(true)} />}
        />
      ) : (
        <View style={styles.grid}>
          {items.map((it, idx) => (
            <View key={it.id} style={styles.cell}>
              <ItemTile item={it} badge={idx === 0 && Date.now() - new Date(it.createdAt).getTime() < 86_400_000 ? "Baru" : undefined} onPress={() => router.push(`/item/${it.id}`)} />
            </View>
          ))}
        </View>
      )}

      {items.length > 0 ? <Button label="Buat outfit dari lemari" onPress={() => router.push({ pathname: "/buat-outfit", params: { wardrobeOnly: "1" } })} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  scan: { flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: colors.mist, borderRadius: radius.lg, padding: 14 },
  scanIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.espresso, alignItems: "center", justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -5 },
  cell: { width: "33.333%", padding: 5 },
});
