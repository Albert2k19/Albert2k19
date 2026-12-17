import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Pressable, StyleSheet, View } from "react-native";
import { OCCASION_LABEL, STYLE_LABEL, formatRupiah } from "@moodis/shared";
import { Header } from "@/components/Header";
import { Icon } from "@/components/Icon";
import { Badge, Body, Button, Empty, ErrorBox, Loading, Screen, Small, Thumb } from "@/components/ui";
import { qk, useMe } from "@/hooks/queries";
import { api, ApiError, buyLink } from "@/lib/api";
import { dedupeByCategory } from "@/lib/outfit";
import { colors, fonts } from "@/lib/theme";

/** Detail kartu inspo: daftar item, harga, dan link beli. */
export default function InspoDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const me = useMe();
  const q = useQuery({ queryKey: qk.inspo(), queryFn: () => api.inspo() });
  const hasAvatar = me.data?.avatar.status === "ready";
  const card = q.data?.cards.find((c) => c.id === id);
  const saved = q.data?.savedIds.includes(id) ?? false;

  const tryOn = useMutation({
    mutationFn: () => api.tryOn({ itemIds: card ? dedupeByCategory(card) : [], avatar: hasAvatar ? "self" : "moodis", occasion: card?.occasion }),
    onSuccess: (t) => {
      void qc.invalidateQueries({ queryKey: qk.me });
      router.push(`/tryon/${t.id}`);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === "QUOTA_EXCEEDED") router.push("/moodis-plus");
    },
  });
  const save = useMutation({
    mutationFn: () => api.toggleSaveInspo(id),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["inspo"] }),
  });

  if (q.isPending) return <Loading />;
  if (q.error) return <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} />;
  if (!card) {
    return (
      <Screen>
        <Header title="Inspo" back />
        <Empty title="Inspo tidak ditemukan" />
      </Screen>
    );
  }

  return (
    <Screen edges={["top", "bottom"]}>
      <Header
        title={card.title}
        back
        right={
          <Pressable onPress={() => save.mutate()} accessibilityLabel={saved ? "Hapus dari simpanan" : "Simpan"} hitSlop={10}>
            <Icon name={saved ? "bookmarkFilled" : "bookmark"} />
          </Pressable>
        }
      />
      <View style={{ flexDirection: "row", gap: 6 }}>
        <Badge label={OCCASION_LABEL[card.occasion]} />
        <Badge label={STYLE_LABEL[card.style]} />
      </View>
      {card.items.map((it) => {
        const link = buyLink(it, "inspo", me.data?.referralCode);
        return (
          <Pressable key={it.id} onPress={() => router.push(`/item/${it.id}`)} style={styles.row}>
            <Thumb uri={it.cutoutUrl ?? it.imageUrl} size={64} />
            <View style={{ flex: 1 }}>
              <Body numberOfLines={2} style={{ fontFamily: fonts.textSemi, fontSize: 14 }}>{it.name}</Body>
              <Small>
                {it.priceIdr ? formatRupiah(it.priceIdr) : ""}
                {it.shopName ? ` · ${it.shopName}` : ""}
              </Small>
              {it.isLocalBrand ? <Badge label="Brand lokal" /> : null}
            </View>
            {link ? <Button small variant="light" label="Shopee" onPress={() => void WebBrowser.openBrowserAsync(link)} /> : null}
          </Pressable>
        );
      })}
      <Button icon="sparkle" label={hasAvatar ? "Coba di avatar" : "Coba di avatar Moodis"} loading={tryOn.isPending} onPress={() => tryOn.mutate()} />
      {tryOn.error && !(tryOn.error instanceof ApiError && tryOn.error.code === "QUOTA_EXCEEDED") ? (
        <Small style={{ color: colors.danger }}>{tryOn.error.message}</Small>
      ) : null}
      <Button
        variant="secondary"
        label="Ubah dengan isi lemariku"
        onPress={() => router.push({ pathname: "/buat-outfit", params: { anchor: card.items[0]?.id ?? "", occasion: card.occasion } })}
      />
      <Small>Moodis mungkin menerima komisi afiliasi dari pembelian, tanpa biaya tambahan untukmu.</Small>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.linen },
});
