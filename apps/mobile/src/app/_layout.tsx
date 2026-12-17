import { Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold } from "@expo-google-fonts/figtree";
import { Nunito_700Bold, Nunito_800ExtraBold } from "@expo-google-fonts/nunito";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack, router, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Loading } from "@/components/ui";
import { useMe } from "@/hooks/queries";
import { api, ApiError } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { getDeviceId } from "@/lib/device";
import { getPushToken } from "@/lib/notifications";
import { initPurchases } from "@/lib/purchases";
import { useSessionStore } from "@/lib/session";
import { colors } from "@/lib/theme";

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, err) => !(err instanceof ApiError && err.status > 0 && err.status < 500) && count < 2,
    },
  },
});

/** Mengarahkan pengguna: belum login → masuk; belum setuju pemrosesan foto → onboarding. */
function AuthGate() {
  const { data: session, isPending } = authClient.useSession();
  const loggedIn = Boolean(session?.user);
  const me = useMe(loggedIn);
  const segments = useSegments();
  const pendingReferral = useSessionStore((s) => s.pendingReferral);
  const setPendingReferral = useSessionStore((s) => s.setPendingReferral);
  const bootstrapped = useRef<string | null>(null);

  useEffect(() => {
    if (isPending) return;
    const first = segments[0] as string | undefined;
    const inAuth = first === "sign-in";
    const inOnboarding = first === "onboarding";
    if (!loggedIn) {
      if (!inAuth) router.replace("/sign-in");
      return;
    }
    if (!me.data) return;
    if (!me.data.consentAt) {
      if (!inOnboarding) router.replace("/onboarding");
      return;
    }
    if (inAuth) router.replace("/");
  }, [isPending, loggedIn, me.data, segments]);

  // Sekali per login: daftarkan perangkat, push, RevenueCat, dan kode undangan tertunda
  useEffect(() => {
    const userId = me.data?.id;
    if (!userId || bootstrapped.current === userId) return;
    bootstrapped.current = userId;
    void (async () => {
      const deviceId = await getDeviceId();
      const pushToken = await getPushToken();
      await api.registerDevice(deviceId, pushToken ?? undefined).catch(() => undefined);
      await initPurchases(userId).catch(() => undefined);
      if (pendingReferral) {
        await api.redeem(pendingReferral, deviceId).catch(() => undefined);
        setPendingReferral(null);
        void queryClient.invalidateQueries({ queryKey: ["me"] });
      }
    })();
  }, [me.data?.id, pendingReferral, setPendingReferral]);

  if (isPending || (loggedIn && me.isPending)) {
    return (
      <View style={{ position: "absolute", inset: 0, backgroundColor: colors.ivory }}>
        <Loading />
      </View>
    );
  }
  return null;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Nunito_700Bold,
    Nunito_800ExtraBold,
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) void SplashScreen.hideAsync().catch(() => undefined);
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ivory } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="onboarding" />
          <Stack.Screen name="buat-outfit" options={{ presentation: "modal" }} />
          <Stack.Screen name="moodis-plus" options={{ presentation: "modal" }} />
          <Stack.Screen name="tryon/[id]" />
          <Stack.Screen name="item/[id]" />
          <Stack.Screen name="inspo/[id]" />
          <Stack.Screen name="referral" />
          <Stack.Screen name="privasi" />
        </Stack>
        <AuthGate />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
