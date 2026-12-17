import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { OCCASION_LABEL, formatRupiah, type ItemDTO } from "@moodis/shared";
import { AvatarFigure } from "@/components/AvatarFigure";
import { Header } from "@/components/Header";
import { Body, Button, Card, ErrorBox, H2, Loading, Screen, Small, Thumb } from "@/components/ui";
import { qk, useMe, useTryon } from "@/hooks/queries";
import { api, ApiError, buyLink } from "@/lib/api";
import { colors, fonts, radius } from "@/lib/theme";

/** Hasil try-on (slide 9): gambar di avatar, item yang belum dimiliki + harga, ulang gratis, sisa kuota. */
export default function TryonResult() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useTryon(id);
  const me = useMe();
  const qc = useQueryClient();
  const [askReason, setAskReason] = useState(false);
  const [reason, setReason] = useState("");

  const retry = useMutation({
    mutationFn: () => api.tryOnRetry(id, reason.trim() || undefined),
    onSuccess: (t) => {
      setAskReason(false);
      setReason("");
      router.replace(`/tryon/${t.id}`);
    },
  });

  if (q.isPending) return <Loading label="Memuat try-on…" />;
  if (q.error) {
    return (
      <Screen>
        <Header title="Hasil try-on" back />
        <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} />
      </Screen>
    );
  }
  const t = q.data;
  const pending = t.status === "queued" || t.status === "processing";

  const open = (item: ItemDTO) => {
    const link = buyLink(item, "tryon", me.data?.referralCode);
    if (link) void WebBrowser.openBrowserAsync(link);
  };

  return (
    <Screen edges={["top", "bottom"]}>
      <Header title="Hasil try-on" back />
      {t.occasion ? <Small>{OCCASION_LABEL[t.occasion]}{t.avatar === "moodis" ? " · avatar Moodis" : ""}</Small> : null}

      <View style={styles.stage}>
        {t.imageUrl ? (
          <Image source={{ uri: t.imageUrl }} style={StyleSheet.absoluteFill} contentFit="contain" transition={200} accessibilityLabel="Hasil try-on" />
        ) : (
          <View style={{ alignItems: "center", gap: 12, opacity: pending ? 0.5 : 1 }}>
            <AvatarFigure height={260} />
          </View>
        )}
        {pending ? (
          <View style={styles.overlay}>
            <Loading label="Memakaikan outfit ke avatar… biasanya 10–30 detik" />
          </View>
        ) : null}
      </View>

      {t.status === "failed" || t.status === "blocked" ? (
        <Card style={{ gap: 6 }}>
          <H2>{t.status === "blocked" ? "Foto tidak bisa diproses" : "Try-on gagal"}</H2>
          <Body muted>
            {t.status === "blocked"
              ? "Penyedia AI menolak gambar ini. Coba kombinasi item lain atau foto avatar lain."
              : "Terjadi kesalahan saat membuat gambar."}{" "}
            Kuota try-on tidak dipotong.
          </Body>
        </Card>
      ) : null}

      {t.missingItems.length ? (
        <View style={{ gap: 4 }}>
          <H2>Belum ada di lemarimu</H2>
          {t.missingItems.map((it) => (
            <View key={it.id} style={styles.row}>
              <Thumb uri={it.cutoutUrl ?? it.imageUrl} size={52} />
              <View style={{ flex: 1 }}>
                <Body numberOfLines={1} style={{ fontFamily: fonts.textSemi, fontSize: 14 }}>{it.name}</Body>
                <Small>
                  {it.priceIdr ? formatRupiah(it.priceIdr) : ""}
                  {it.shopName ? ` · ${it.shopName}` : ""}
                  {it.isLocalBrand ? " · Brand lokal" : ""}
                </Small>
              </View>
              {it.buyUrl ? <Button small label="Lihat di Shopee" onPress={() => open(it)} /> : null}
            </View>
          ))}
          <Small>Moodis mungkin menerima komisi afiliasi dari pembelian, tanpa biaya tambahan untukmu.</Small>
        </View>
      ) : t.status === "succeeded" ? (
        <Small>Semua item dari lemarimu.</Small>
      ) : null}

      {t.status !== "queued" && t.status !== "processing" && t.avatar === "self" ? (
        askReason ? (
          <Card style={{ gap: 8 }}>
            <Body>Apa yang kurang pas? (opsional)</Body>
            <TextInput
              value={reason}
              onChangeText={setReason}
              placeholder="Mis. warna celana beda, wajah berubah"
              placeholderTextColor={colors.taupe}
              style={styles.input}
              maxLength={300}
            />
            <Button small label="Ulang gratis" loading={retry.isPending} onPress={() => retry.mutate()} />
            {retry.error ? <Small style={{ color: colors.danger }}>{retry.error.message}</Small> : null}
          </Card>
        ) : (
          <Pressable onPress={() => setAskReason(true)} accessibilityRole="button" style={{ alignSelf: "center", padding: 6 }}>
            <Body>
              Hasil kurang pas? <Body style={{ fontFamily: fonts.textSemi, textDecorationLine: "underline" }}>Ulang gratis</Body>
            </Body>
          </Pressable>
        )
      ) : null}

      <Small style={{ textAlign: "center" }}>Sisa {t.remaining} try-on</Small>
      {t.remaining === 0 ? (
        <Button
          variant="secondary"
          label="Tambah try-on"
          onPress={() => {
            void qc.invalidateQueries({ queryKey: qk.me });
            router.push("/moodis-plus");
          }}
        />
      ) : null}
      {retry.error instanceof ApiError && retry.error.code === "QUOTA_EXCEEDED" && !askReason ? (
        <Small style={{ textAlign: "center" }}>{retry.error.message}</Small>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stage: { height: 420, borderRadius: radius.lg, backgroundColor: colors.mist, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  overlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(248,244,237,0.6)" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.linen },
  input: { backgroundColor: colors.ivory, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontFamily: "Figtree_400Regular", fontSize: 15, color: colors.espresso },
});
