import { Link } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, TextInput, View } from "react-native";
import { Body, Button, Logo, Screen, Small } from "@/components/ui";
import { authClient } from "@/lib/auth-client";
import { useSessionStore } from "@/lib/session";
import { colors, fonts, radius } from "@/lib/theme";

/** Login email hanya untuk pengembangan (server menolaknya di produksi). */
const DEV_LOGIN = __DEV__ || process.env.EXPO_PUBLIC_DEV_LOGIN === "1";

export default function SignIn() {
  const setPendingReferral = useSessionStore((s) => s.setPendingReferral);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const rememberCode = () => {
    const c = code.trim().toUpperCase();
    setPendingReferral(/^[A-Z0-9]{6,12}$/.test(c) ? c : null);
  };

  const social = async (provider: "google" | "apple") => {
    setError(null);
    setBusy(provider);
    rememberCode();
    try {
      const callbackURL = Platform.OS === "web" ? window.location.origin : "/";
      const res = await authClient.signIn.social({ provider, callbackURL });
      if (res.error) setError(res.error.message ?? "Gagal masuk. Coba lagi.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal masuk. Coba lagi.");
    } finally {
      setBusy(null);
    }
  };

  const devLogin = async () => {
    setError(null);
    setBusy("email");
    rememberCode();
    try {
      const signIn = await authClient.signIn.email({ email: email.trim(), password });
      if (signIn.error) {
        const signUp = await authClient.signUp.email({ email: email.trim(), password, name: email.split("@")[0] || "Pengguna" });
        if (signUp.error) setError(signUp.error.message ?? "Gagal masuk");
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen style={styles.wrap}>
      <View style={styles.hero}>
        <Logo size={44} color={colors.ivory} />
        <Body style={styles.tagline}>Stylist AI untuk lemari dan gaya Indonesia.</Body>
        <Small style={{ color: colors.sand }}>
          Cocokkan inspirasi dari TikTok, Instagram, dan Pinterest dengan isi lemarimu, coba di avatarmu sendiri, lalu beli hanya yang kurang.
        </Small>
      </View>

      <View style={{ gap: 12 }}>
        <Button label="Lanjut dengan Google" onPress={() => void social("google")} loading={busy === "google"} />
        {Platform.OS !== "android" ? (
          <Button label="Lanjut dengan Apple" variant="secondary" onPress={() => void social("apple")} loading={busy === "apple"} />
        ) : null}
        <TextInput
          value={code}
          onChangeText={setCode}
          placeholder="Kode undangan (opsional)"
          placeholderTextColor={colors.taupe}
          autoCapitalize="characters"
          maxLength={12}
          style={styles.input}
          accessibilityLabel="Kode undangan"
        />
        <Small>Punya kode dari teman? Masukkan untuk bonus 10 try-on.</Small>
        {error ? <Body style={{ color: colors.danger }}>{error}</Body> : null}
      </View>

      {DEV_LOGIN ? (
        <View style={styles.dev}>
          <Small muted={false}>Mode pengembangan: masuk dengan email</Small>
          <TextInput value={email} onChangeText={setEmail} placeholder="email@contoh.id" autoCapitalize="none" keyboardType="email-address" style={styles.input} placeholderTextColor={colors.taupe} accessibilityLabel="Email" />
          <TextInput value={password} onChangeText={setPassword} placeholder="Kata sandi (min. 8)" secureTextEntry style={styles.input} placeholderTextColor={colors.taupe} accessibilityLabel="Kata sandi" />
          <Button label="Masuk / daftar" variant="light" onPress={() => void devLogin()} loading={busy === "email"} disabled={!email || password.length < 8} />
        </View>
      ) : null}

      <Small style={{ textAlign: "center" }}>
        Khusus pengguna 18 tahun ke atas. Dengan masuk, kamu menyetujui{" "}
        <Link href="/privasi" style={{ textDecorationLine: "underline", color: colors.espresso }}>
          kebijakan privasi
        </Link>{" "}
        Moodis.
      </Small>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 24, paddingTop: 12 },
  hero: { backgroundColor: colors.espresso, borderRadius: radius.lg, padding: 24, gap: 12, minHeight: 260, justifyContent: "flex-end" },
  tagline: { fontFamily: fonts.title, fontSize: 24, lineHeight: 30, color: colors.ivory },
  input: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.linen,
    paddingHorizontal: 16,
    paddingVertical: 13,
    fontFamily: fonts.text,
    fontSize: 15,
    color: colors.espresso,
  },
  dev: { gap: 10, padding: 16, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.linen, borderStyle: "dashed" },
});
