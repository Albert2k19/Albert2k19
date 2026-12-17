import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { AvatarFigure } from "@/components/AvatarFigure";
import { Body, Button, Checkbox, Chip, Screen, Small, Title } from "@/components/ui";
import { qk, useMe } from "@/hooks/queries";
import { api } from "@/lib/api";
import { pickImages } from "@/lib/image";
import { useSessionStore } from "@/lib/session";
import { colors, radius } from "@/lib/theme";

/** "Buat avatar kamu" (slide 8): satu foto, satu avatar kanonik. Persetujuan diminta di awal (UU PDP). */
export default function Onboarding() {
  const qc = useQueryClient();
  const me = useMe();
  const setAvatarSkipped = useSessionStore((s) => s.setAvatarSkipped);
  const [agree, setAgree] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const consented = Boolean(me.data?.consentAt);

  const ensureConsent = async () => {
    if (!consented) await api.consent();
  };

  const submit = async (camera: boolean) => {
    setError(null);
    try {
      const [photo] = await pickImages({ camera });
      if (!photo) return;
      setBusy(true);
      setPreview(photo);
      await ensureConsent();
      await api.createAvatar(photo);
      await qc.invalidateQueries({ queryKey: qk.me });
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengunggah foto");
    } finally {
      setBusy(false);
    }
  };

  const skip = async () => {
    setBusy(true);
    try {
      await ensureConsent();
      setAvatarSkipped(true);
      await qc.invalidateQueries({ queryKey: qk.me });
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan persetujuan");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <Title>Buat avatar kamu</Title>
        <Small>Cukup satu foto seluruh badan. Avatar dipakai untuk semua try-on.</Small>
      </View>

      <View style={styles.frame}>
        {preview ? <Image source={{ uri: preview }} style={StyleSheet.absoluteFill} contentFit="contain" /> : <AvatarFigure height={300} />}
      </View>

      <View style={styles.tips}>
        <Chip label="Cahaya terang" />
        <Chip label="Menghadap depan" />
        <Chip label="Latar polos" />
      </View>

      <View style={styles.consent}>
        <Checkbox value={agree || consented} onChange={setAgree}>
          <Small muted={false}>
            Saya berusia 18 tahun ke atas dan setuju foto diproses penyedia AI (fal, OpenAI melalui fal, dan Google) hanya untuk avatar, lemari, dan
            try-on. Foto bisa dihapus kapan saja.
          </Small>
        </Checkbox>
      </View>

      {error ? <Body style={{ color: colors.danger }}>{error}</Body> : null}

      <Button label="Ambil foto" icon="camera" onPress={() => void submit(true)} disabled={!(agree || consented)} loading={busy} />
      <Button label="Pilih dari galeri" variant="ghost" onPress={() => void submit(false)} disabled={!(agree || consented) || busy} />
      <Button label="Nanti saja" variant="ghost" onPress={() => void skip()} disabled={!(agree || consented) || busy} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  frame: {
    height: 340,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.sand,
    backgroundColor: colors.mist,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  tips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  consent: { backgroundColor: colors.mist, borderRadius: radius.md, padding: 14 },
});
