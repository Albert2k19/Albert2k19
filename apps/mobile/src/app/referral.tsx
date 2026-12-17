import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Share, StyleSheet, TextInput, View } from "react-native";
import { REFERRAL, formatRupiah } from "@moodis/shared";
import { Header } from "@/components/Header";
import { Body, Button, Card, Chip, ErrorBox, H2, Loading, Screen, Small, Title } from "@/components/ui";
import { qk } from "@/hooks/queries";
import { api } from "@/lib/api";
import { notify } from "@/lib/confirm";
import { colors, fonts, radius } from "@/lib/theme";

const EWALLETS = [
  { id: "gopay", label: "GoPay" },
  { id: "ovo", label: "OVO" },
  { id: "dana", label: "DANA" },
  { id: "shopeepay", label: "ShopeePay" },
] as const;

/** Undang teman: teman dapat +10 try-on, kamu dapat komisi saat teman pertama kali membayar Moodis+. */
export default function Referral() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: qk.referral, queryFn: api.referral });
  const [ewallet, setEwallet] = useState<(typeof EWALLETS)[number]["id"]>("gopay");
  const [account, setAccount] = useState("");

  const payout = useMutation({
    mutationFn: () => api.payout(ewallet, account.trim()),
    onSuccess: (r) => {
      setAccount("");
      void qc.invalidateQueries({ queryKey: qk.referral });
      notify("Penarikan diajukan", `${formatRupiah(r.amountIdr)} akan dikirim setelah diverifikasi.`);
    },
  });

  if (q.isPending) return <Loading />;
  if (q.error) return <ErrorBox message={q.error.message} onRetry={() => void q.refetch()} />;
  const r = q.data;

  const share = () =>
    void Share.share({
      message: `Coba Moodis, AI stylist buat lemarimu. Pakai kode ${r.code} saat daftar, dapat +${REFERRAL.inviteeBonusTryons} try-on gratis.`,
    });

  return (
    <Screen edges={["top", "bottom"]}>
      <Header title="Undang teman" back />
      <Card style={{ alignItems: "center", gap: 8 }}>
        <Small>Kode undanganmu</Small>
        <Title style={{ letterSpacing: 3 }}>{r.code}</Title>
        <Button small label="Bagikan kode" onPress={share} />
      </Card>
      <Body muted>
        Teman yang daftar dengan kodemu dapat +{REFERRAL.inviteeBonusTryons} try-on. Kamu dapat {formatRupiah(REFERRAL.commissionIdr)} saat
        teman itu pertama kali membayar Moodis+.
      </Body>

      <View style={styles.stats}>
        <Stat label="Diundang" value={String(r.invitedCount)} />
        <Stat label="Berlangganan" value={String(r.subscribedCount)} />
        <Stat label="Saldo" value={formatRupiah(r.balanceIdr)} />
      </View>
      {r.pendingIdr ? <Small>Dalam proses penarikan: {formatRupiah(r.pendingIdr)}</Small> : null}

      <Card style={{ gap: 10 }}>
        <H2>Tarik saldo</H2>
        <Small>Minimal {formatRupiah(r.minPayoutIdr)}. Dikirim ke e-wallet setelah diverifikasi.</Small>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {EWALLETS.map((e) => (
            <Chip key={e.id} label={e.label} active={ewallet === e.id} onPress={() => setEwallet(e.id)} style={ewallet === e.id ? undefined : { backgroundColor: colors.ivory }} />
          ))}
        </View>
        <TextInput
          value={account}
          onChangeText={setAccount}
          placeholder="Nomor HP e-wallet (08…)"
          placeholderTextColor={colors.taupe}
          keyboardType="phone-pad"
          style={styles.input}
          maxLength={14}
          accessibilityLabel="Nomor e-wallet"
        />
        <Button label="Ajukan penarikan" disabled={!r.canPayout || !/^08\d{8,11}$/.test(account.trim())} loading={payout.isPending} onPress={() => payout.mutate()} />
        {!r.canPayout ? <Small>Saldo belum mencapai minimal penarikan.</Small> : null}
        {payout.error ? <Small style={{ color: colors.danger }}>{payout.error.message}</Small> : null}
      </Card>
      <Small>Satu perangkat satu akun. Kode sendiri tidak bisa dipakai. Komisi harian dibatasi untuk mencegah penyalahgunaan.</Small>
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Body style={{ fontFamily: fonts.title, fontSize: 17 }}>{value}</Body>
      <Small>{label}</Small>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: "row", gap: 8 },
  stat: { flex: 1, backgroundColor: colors.mist, borderRadius: radius.md, padding: 12, alignItems: "center", gap: 2 },
  input: { backgroundColor: colors.ivory, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontFamily: fonts.text, fontSize: 15, color: colors.espresso },
});
