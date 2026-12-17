import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PRICING, formatRupiah } from "@moodis/shared";
import { Icon } from "@/components/Icon";
import { Body, Button, H2, IconButton, Logo, Small, Title } from "@/components/ui";
import { qk, useMe } from "@/hooks/queries";
import { notify } from "@/lib/confirm";
import { buyPackage, buyTryonPack, getPlusPackages, purchasesAvailable, restore, type PlanPackage } from "@/lib/purchases";
import { colors, fonts, radius } from "@/lib/theme";

const FEATURES = [
  "100 try-on per bulan",
  "Lemari tanpa batas",
  "Analisis warna kulit",
  "Planner & stylist penuh",
];

/** Paywall Moodis+ (slide 9). Tagihan lewat App Store / Google Play (RevenueCat). */
export default function MoodisPlus() {
  const qc = useQueryClient();
  const me = useMe();
  const [plan, setPlan] = useState<"monthly" | "yearly">("yearly");
  const pk = useQuery({ queryKey: ["plus-packages"], queryFn: getPlusPackages, enabled: purchasesAvailable() });
  const storePrice = (id: PlanPackage["id"]) => pk.data?.find((p) => p.id === id)?.priceString;

  const done = (title: string, msg: string) => {
    // Status langganan dikirim RevenueCat ke server lewat webhook; beri jeda singkat lalu segarkan
    setTimeout(() => void qc.invalidateQueries({ queryKey: qk.me }), 3000);
    notify(title, msg);
  };

  const subscribe = useMutation({
    mutationFn: async () => {
      const p = pk.data?.find((x) => x.id === plan);
      if (!p) throw new Error(purchasesAvailable() ? "Paket belum tersedia di toko. Coba lagi nanti." : "Berlangganan tersedia di aplikasi Android dan iOS.");
      await buyPackage(p);
    },
    onSuccess: () => done("Selamat datang di Moodis+", "Langgananmu aktif dalam beberapa detik."),
    onError: (e) => notify("Belum berhasil", e.message),
  });
  const pack = useMutation({
    mutationFn: buyTryonPack,
    onSuccess: () => done("Paket try-on dibeli", `+${PRICING.tryonPackAmount} try-on ditambahkan ke akunmu.`),
    onError: (e) => notify("Belum berhasil", e.message),
  });
  const restoreM = useMutation({
    mutationFn: restore,
    onSuccess: () => done("Pembelian dipulihkan", "Jika ada langganan aktif, statusmu akan diperbarui."),
    onError: (e) => notify("Gagal", e.message),
  });

  const isPlus = me.data?.plan === "plus";
  const monthlyPerYear = PRICING.plusMonthlyIdr * 12;
  const save = Math.round((1 - PRICING.plusYearlyIdr / monthlyPerYear) * 100);

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScrollView contentContainerStyle={{ padding: 22, gap: 18 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Logo color={colors.ivory} size={24} />
          <IconButton name="close" label="Tutup" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
        </View>
        <Title style={{ color: colors.ivory }}>{isPlus ? "Kamu pengguna Moodis+" : "Gaya tanpa batas dengan Moodis+"}</Title>

        <View style={{ gap: 12 }}>
          {FEATURES.map((f) => (
            <View key={f} style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
              <View style={styles.check}>
                <Icon name="check" size={14} color={colors.espresso} strokeWidth={2.6} />
              </View>
              <Body style={{ color: colors.ivory }}>{f}</Body>
            </View>
          ))}
        </View>

        {!isPlus ? (
          <>
            <View style={{ gap: 10 }}>
              <PlanOption
                active={plan === "monthly"}
                title="Bulanan"
                price={storePrice("monthly") ?? formatRupiah(PRICING.plusMonthlyIdr)}
                note="per bulan"
                onPress={() => setPlan("monthly")}
              />
              <PlanOption
                active={plan === "yearly"}
                title="Tahunan"
                price={storePrice("yearly") ?? formatRupiah(PRICING.plusYearlyIdr)}
                note={`per tahun · hemat ${save}%`}
                onPress={() => setPlan("yearly")}
              />
            </View>
            <Button variant="light" label="Mulai Moodis+" loading={subscribe.isPending} onPress={() => subscribe.mutate()} />
          </>
        ) : null}

        <View style={styles.packBox}>
          <H2 style={{ color: colors.ivory }}>Paket +{PRICING.tryonPackAmount} try-on</H2>
          <Small style={{ color: colors.sand }}>
            {formatRupiah(PRICING.tryonPackIdr)}, sekali beli, untuk pengguna Gratis maupun Moodis+.
          </Small>
          <Button small variant="secondary" label="Beli paket" loading={pack.isPending} onPress={() => pack.mutate()} style={{ alignSelf: "flex-start" }} />
        </View>

        <Small style={{ color: colors.sand, textAlign: "center" }}>
          Tagihan lewat App Store / Google Play. Langganan diperpanjang otomatis dan bisa dibatalkan kapan saja di pengaturan toko.
        </Small>
        {!purchasesAvailable() ? (
          <Small style={{ color: colors.sand, textAlign: "center" }}>Pembelian hanya tersedia di aplikasi Android dan iOS.</Small>
        ) : null}
        <Pressable onPress={() => restoreM.mutate()} style={{ alignSelf: "center", padding: 6 }}>
          <Small style={{ color: colors.ivory, textDecorationLine: "underline" }}>Pulihkan pembelian</Small>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function PlanOption({ active, title, price, note, onPress }: { active: boolean; title: string; price: string; note: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.plan, active && { borderColor: colors.ivory, backgroundColor: "rgba(248,244,237,0.08)" }]}
    >
      <View style={[styles.radio, active && { backgroundColor: colors.ivory }]} />
      <View style={{ flex: 1 }}>
        <Body style={{ color: colors.ivory, fontFamily: fonts.textSemi }}>{title}</Body>
        <Small style={{ color: colors.sand }}>{note}</Small>
      </View>
      <Body style={{ color: colors.ivory, fontFamily: fonts.title }}>{price}</Body>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.espresso },
  check: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.sand, alignItems: "center", justifyContent: "center" },
  plan: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1.5, borderColor: "rgba(216,206,190,0.35)", borderRadius: radius.lg, padding: 16 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.ivory },
  packBox: { borderRadius: radius.lg, padding: 16, gap: 8, backgroundColor: "rgba(248,244,237,0.08)" },
});
