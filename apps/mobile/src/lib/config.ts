import Constants from "expo-constants";
import { Platform } from "react-native";

function defaultApiUrl(): string {
  if (Platform.OS === "web") return "http://localhost:8787";
  // Expo Go / dev build: pakai IP laptop yang menjalankan Metro
  const host = Constants.expoConfig?.hostUri?.split(":")[0];
  return host ? `http://${host}:8787` : "http://localhost:8787";
}

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || defaultApiUrl()).replace(/\/$/, "");
export const REVENUECAT_KEYS = {
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? "",
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? "",
};
