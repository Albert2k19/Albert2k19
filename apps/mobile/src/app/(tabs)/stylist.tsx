import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { formatRupiah, type ScanResultDTO } from "@moodis/shared";
import { Header } from "@/components/Header";
import { Icon } from "@/components/Icon";
import { Badge, Body, Button, Chip, Empty, ErrorBox, Loading, Screen, Small, Thumb } from "@/components/ui";
import { qk, useMe } from "@/hooks/queries";
import { api, ApiError, buyLink } from "@/lib/api";
import { pickImages } from "@/lib/image";
import { dedupeByCategory } from "@/lib/outfit";
import { colors, fonts, radius } from "@/lib/theme";

export default function Stylist() {
  const [mode, setMode] = useState<"scan" | "chat">("scan");
  return (
    <Screen scroll={false} style={{ padding: 20, gap: 12 }}>
      <Header title="Stylist" />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Chip label="Scan outfit" active={mode === "scan"} onPress={() => setMode("scan")} />
        <Chip label="Tanya stylist" active={mode === "chat"} onPress={() => setMode("chat")} />
      </View>
      {mode === "scan" ? <ScanPanel /> : <ChatPanel />}
    </Screen>
  );
}

/** Scan outfit (slide 9): kirim screenshot → item dipisahkan, cek lemari, cari yang mirip. */
function ScanPanel() {
  const qc = useQueryClient();
  const me = useMe();
  const [result, setResult] = useState<ScanResultDTO | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scan = useMutation({
    mutationFn: api.scan,
    onSuccess: (r) => {
      setResult(r);
      void qc.invalidateQueries({ queryKey: qk.me });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === "QUOTA_EXCEEDED") router.push("/moodis-plus");
      setError(e.message);
    },
  });

  const tryAll = useMutation({
    mutationFn: () => {
      const items = (result?.detected ?? [])
        .map((d) => d.inWardrobe ?? d.similar[0])
        .filter((x): x is NonNullable<typeof x> => Boolean(x));
      const ids = dedupeByCategory({ items });
      return api.tryOn({ itemIds: ids, avatar: me.data?.avatar.status === "ready" ? "self" : "moodis" });
    },
    onSuccess: (t) => router.push(`/tryon/${t.id}`),
    onError: (e) => {
      if (e instanceof ApiError && e.code === "QUOTA_EXCEEDED") router.push("/moodis-plus");
      else setError(e.message);
    },
  });

  const pick = async () => {
    setError(null);
    try {
      const [shot] = await pickImages();
      if (!shot) return;
      setPreview(shot);
      setResult(null);
      scan.mutate(shot);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memilih gambar");
    }
  };

  const used = me.data?.quota.scanOutfitToday;
  const owned = result?.detected.filter((d) => d.inWardrobe).length ?? 0;
  const hasCatalogOnly = result?.detected.some((d) => !d.inWardrobe) ?? false;

  return (
    <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 40 }}>
      <View style={styles.scanHead}>
        <View style={{ flex: 1, gap: 6 }}>
          <Body>Kirim screenshot outfit dari TikTok, Instagram, atau Pinterest.</Body>
          {used ? (
            <Small>
              Sisa hari ini: {Math.max(0, used.limit - used.used)} dari {used.limit}
            </Small>
          ) : null}
          <Button small icon="image" label="Pilih screenshot" onPress={() => void pick()} loading={scan.isPending} style={{ alignSelf: "flex-start" }} />
        </View>
        <View style={styles.shot}>
          {preview ? <Image source={{ uri: preview }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="image" color={colors.taupe} />}
          <Small style={styles.shotLabel}>Screenshot</Small>
        </View>
      </View>

      {error ? <ErrorBox message={error} /> : null}
      {scan.isPending ? <Loading label="Memisahkan setiap item…" /> : null}

      {result ? (
        <>
          <Body>
            <Body style={{ fontFamily: fonts.textSemi }}>Ketemu {result.detected.length} item.</Body>{" "}
            {owned > 0 ? `${owned} sudah ada di lemarimu.` : "Belum ada yang cocok di lemarimu."}
          </Body>
          {result.detected.map((d, i) => {
            const alt = d.similar[0];
            const link = alt ? buyLink(alt, "scan", me.data?.referralCode) : null;
            return (
              <View key={`${d.label}-${i}`} style={styles.row}>
                <Thumb uri={d.inWardrobe?.cutoutUrl ?? alt?.cutoutUrl} size={44} />
                <View style={{ flex: 1 }}>
                  <Body style={{ fontFamily: fonts.textSemi, fontSize: 14 }}>{d.label}</Body>
                  <Small>{d.inWardrobe ? d.inWardrobe.name : alt?.priceIdr ? `Mirip, ${formatRupiah(alt.priceIdr)}` : "Belum ada yang mirip"}</Small>
                </View>
                {d.inWardrobe ? (
                  <Badge label="Ada di lemari" />
                ) : alt && link ? (
                  <Pressable onPress={() => void WebBrowser.openBrowserAsync(link)} accessibilityLabel={`Beli ${alt.name}`}>
                    <Badge dark label={alt.isLocalBrand ? "Brand lokal" : "Shopee"} />
                  </Pressable>
                ) : null}
              </View>
            );
          })}
          <Button label="Coba semua di avatar" onPress={() => tryAll.mutate()} loading={tryAll.isPending} />
          {hasCatalogOnly ? <Small>Item yang belum kamu punya diambil dari katalog yang mirip.</Small> : null}
        </>
      ) : null}
    </ScrollView>
  );
}

function ChatPanel() {
  const qc = useQueryClient();
  const scrollRef = useRef<ScrollView>(null);
  const [text, setText] = useState("");
  const me = useMe();
  const q = useQuery({ queryKey: qk.stylist, queryFn: api.stylistMessages, select: (d) => d.messages });
  const send = useMutation({
    mutationFn: api.stylistSend,
    onSuccess: () => {
      setText("");
      void qc.invalidateQueries({ queryKey: qk.stylist });
      void qc.invalidateQueries({ queryKey: qk.me });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === "QUOTA_EXCEEDED") router.push("/moodis-plus");
    },
  });
  const quota = me.data?.quota.stylistToday;
  const suggestions = ["Outfit kondangan outdoor siang?", "Padu padan batik buat ngantor", "Baju kampus yang adem"];

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }} keyboardVerticalOffset={90}>
      <ScrollView ref={scrollRef} contentContainerStyle={{ gap: 10, paddingBottom: 12 }} onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}>
        {q.isPending ? (
          <Loading />
        ) : q.error ? (
          <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} />
        ) : q.data.length === 0 ? (
          <Empty title="Tanya apa saja soal gaya" body="Stylist memakai isi lemarimu dulu, lalu menyarankan yang kurang dari katalog." />
        ) : (
          q.data.map((m) => (
            <View key={m.id} style={[styles.bubble, m.role === "user" ? styles.mine : styles.theirs]}>
              <Body style={m.role === "user" ? { color: colors.ivory } : undefined}>{m.content}</Body>
              {m.items.length ? (
                <ScrollView horizontal contentContainerStyle={{ gap: 8, marginTop: 8 }}>
                  {m.items.map((it) => (
                    <Pressable key={it.id} onPress={() => router.push(`/item/${it.id}`)} style={{ alignItems: "center", width: 72 }}>
                      <Thumb uri={it.cutoutUrl} size={64} style={{ backgroundColor: colors.ivory }} />
                      <Small numberOfLines={1}>{it.source === "wardrobe" ? "Lemarimu" : it.priceIdr ? formatRupiah(it.priceIdr) : ""}</Small>
                    </Pressable>
                  ))}
                </ScrollView>
              ) : null}
            </View>
          ))
        )}
        {send.isPending ? <Small>Stylist sedang mengetik…</Small> : null}
        {send.error ? <Small style={{ color: colors.danger }}>{send.error.message}</Small> : null}
      </ScrollView>
      {q.data?.length === 0 ? (
        <ScrollView horizontal contentContainerStyle={{ gap: 8, paddingVertical: 6 }} showsHorizontalScrollIndicator={false}>
          {suggestions.map((s) => (
            <Chip key={s} label={s} onPress={() => send.mutate(s)} />
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.inputRow}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Tulis pertanyaan…"
          placeholderTextColor={colors.taupe}
          style={styles.input}
          maxLength={1000}
          onSubmitEditing={() => text.trim() && send.mutate(text.trim())}
          accessibilityLabel="Pesan untuk stylist"
        />
        <Pressable style={styles.send} onPress={() => text.trim() && send.mutate(text.trim())} disabled={send.isPending} accessibilityLabel="Kirim">
          <Icon name="send" color={colors.ivory} size={18} />
        </Pressable>
      </View>
      {quota ? (
        <Small style={{ textAlign: "center", marginTop: 4 }}>
          {Math.max(0, quota.limit - quota.used)} pesan tersisa hari ini
        </Small>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scanHead: { flexDirection: "row", gap: 12, alignItems: "stretch" },
  shot: { width: 104, height: 130, borderRadius: radius.md, backgroundColor: colors.espresso, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  shotLabel: { position: "absolute", bottom: 4, color: colors.sand, fontSize: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.linen },
  bubble: { padding: 12, borderRadius: radius.lg, maxWidth: "88%" },
  mine: { alignSelf: "flex-end", backgroundColor: colors.espresso, borderBottomRightRadius: 6 },
  theirs: { alignSelf: "flex-start", backgroundColor: colors.mist, borderBottomLeftRadius: 6 },
  inputRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  input: { flex: 1, backgroundColor: colors.white, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.linen, paddingHorizontal: 16, paddingVertical: 12, fontFamily: fonts.text, fontSize: 15, color: colors.espresso },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.espresso, alignItems: "center", justifyContent: "center" },
});
