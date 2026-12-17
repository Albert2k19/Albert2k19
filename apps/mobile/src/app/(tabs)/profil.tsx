import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { PRICING, formatRupiah, type QuotaStatusDTO } from "@moodis/shared";
import { AvatarFigure } from "@/components/AvatarFigure";
import { Header } from "@/components/Header";
import { Icon, type IconName } from "@/components/Icon";
import { Badge, Body, Button, Card, ErrorBox, H2, Loading, Screen, Small } from "@/components/ui";
import { qk, useMe } from "@/hooks/queries";
import { api } from "@/lib/api";
import { authClient, clearLocalSession } from "@/lib/auth-client";
import { confirm, notify } from "@/lib/confirm";
import { pickImages } from "@/lib/image";
import { colors, fonts, radius } from "@/lib/theme";

export default function Profil() {
  const qc = useQueryClient();
  const me = useMe();

  const newAvatar = useMutation({
    mutationFn: async (source: "camera" | "library") => {
      const [photo] = await pickImages({ camera: source === "camera" });
      if (!photo) return null;
      return api.createAvatar(photo);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.me }),
    onError: (e) => notify("Gagal", e.message),
  });

  const signOut = async () => {
    await authClient.signOut().catch(() => undefined);
    clearLocalSession();
    qc.clear();
    router.replace("/sign-in");
  };

  const deletePhotos = useMutation({
    mutationFn: api.deletePhotos,
    onSuccess: () => {
      void qc.invalidateQueries();
      notify("Foto dihapus", "Foto avatar dan foto lemarimu sudah dihapus dari server.");
    },
    onError: (e) => notify("Gagal", e.message),
  });

  const deleteAccount = useMutation({
    mutationFn: api.deleteAccount,
    onSuccess: () => void signOut(),
    onError: (e) => notify("Gagal", e.message),
  });

  if (me.isPending) return <Loading />;
  if (me.error) return <ErrorBox message={me.error.message} onRetry={() => void me.refetch()} />;
  const m = me.data;
  const isPlus = m.plan === "plus";

  return (
    <Screen>
      <Header title="Profil" />
      <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
        <View style={styles.avatar}>
          {m.avatar.url ? <Image source={{ uri: m.avatar.url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <AvatarFigure height={110} />}
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <H2>{m.name || "Pengguna Moodis"}</H2>
          <Small>{m.email}</Small>
          <Badge dark={isPlus} label={isPlus ? "Moodis+" : "Gratis"} />
        </View>
      </View>

      <Card style={{ gap: 8 }}>
        <H2>Avatar</H2>
        <Small>
          {m.avatar.status === "ready"
            ? "Avatarmu siap dipakai untuk try-on."
            : m.avatar.status === "processing"
              ? "Avatar sedang dibuat…"
              : m.avatar.status === "failed"
                ? "Avatar gagal dibuat. Coba foto lain: cahaya terang, menghadap depan, latar polos."
                : "Belum ada avatar. Kamu tetap bisa mencoba outfit di avatar Moodis."}
        </Small>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button small icon="camera" label="Ambil foto" loading={newAvatar.isPending} onPress={() => newAvatar.mutate("camera")} />
          <Button small variant="light" icon="image" label="Dari galeri" onPress={() => newAvatar.mutate("library")} />
        </View>
      </Card>

      <QuotaCard quota={m.quota} />

      {!isPlus ? (
        <Card style={{ backgroundColor: colors.espresso, gap: 8 }} onPress={() => router.push("/moodis-plus")}>
          <H2 style={{ color: colors.ivory }}>Moodis+</H2>
          <Small style={{ color: colors.sand }}>
            100 try-on/bulan, lemari tanpa batas, planner dan stylist penuh. Mulai {formatRupiah(PRICING.plusMonthlyIdr)}/bulan.
          </Small>
          <Button small variant="light" label="Lihat Moodis+" onPress={() => router.push("/moodis-plus")} style={{ alignSelf: "flex-start" }} />
        </Card>
      ) : null}

      <View style={{ gap: 2 }}>
        <Row icon="gift" label="Undang teman" detail={`Kode ${m.referralCode}`} onPress={() => router.push("/referral")} />
        <Row icon="sparkle" label={isPlus ? "Kelola Moodis+" : "Paket try-on +40"} onPress={() => router.push("/moodis-plus")} />
        <Row icon="check" label="Privasi & data" onPress={() => router.push("/privasi")} />
        <Row
          icon="trash"
          label="Hapus semua foto"
          detail="Avatar, foto lemari, hasil try-on"
          onPress={() =>
            void confirm("Hapus semua foto?", "Avatar, foto lemari, dan hasil try-on akan dihapus permanen.", "Hapus").then(
              (ok) => ok && deletePhotos.mutate(),
            )
          }
        />
        <Row
          icon="close"
          label="Hapus akun"
          danger
          onPress={() =>
            void confirm("Hapus akun?", "Akun dan seluruh datamu akan dihapus permanen. Langganan aktif dibatalkan lewat App Store/Google Play.", "Hapus akun").then(
              (ok) => ok && deleteAccount.mutate(),
            )
          }
        />
      </View>
      <Button variant="secondary" label="Keluar" onPress={() => void signOut()} />
    </Screen>
  );
}

function QuotaCard({ quota }: { quota: QuotaStatusDTO }) {
  const lines: Array<[string, string]> = [
    [
      "Try-on",
      `${quota.tryon.remaining} tersisa${quota.tryon.period === "lifetime" ? " (gratis)" : " bulan ini"}${quota.tryon.bonus ? `, termasuk bonus ${quota.tryon.bonus}` : ""}`,
    ],
    ["Lemari", quota.wardrobe.limit ? `${quota.wardrobe.count} / ${quota.wardrobe.limit} item` : `${quota.wardrobe.count} item`],
    ["Scan & buat outfit", `${quota.scanOutfitToday.used} / ${quota.scanOutfitToday.limit} hari ini`],
    ["Pesan stylist", `${quota.stylistToday.used} / ${quota.stylistToday.limit} hari ini`],
  ];
  return (
    <Card style={{ gap: 8 }}>
      <H2>Kuota</H2>
      {lines.map(([k, v]) => (
        <View key={k} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
          <Body muted>{k}</Body>
          <Body style={{ fontFamily: fonts.textSemi, flexShrink: 1, textAlign: "right" }}>{v}</Body>
        </View>
      ))}
    </Card>
  );
}

function Row({ icon, label, detail, onPress, danger }: { icon: IconName; label: string; detail?: string; onPress: () => void; danger?: boolean }): ReactNode {
  const c = danger ? colors.danger : colors.espresso;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
      <Icon name={icon} color={c} size={20} />
      <View style={{ flex: 1 }}>
        <Body style={{ color: c }}>{label}</Body>
        {detail ? <Small>{detail}</Small> : null}
      </View>
      <Icon name="chevron" color={colors.taupe} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 84, height: 110, borderRadius: radius.md, backgroundColor: colors.mist, overflow: "hidden", alignItems: "center", justifyContent: "flex-end" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.linen },
});
