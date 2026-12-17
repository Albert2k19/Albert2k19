/** ID perangkat stabil (anti-kecurangan referral: satu perangkat satu akun). */
import * as Application from "expo-application";
import { Platform } from "react-native";
import { kv } from "./storage";

const KEY = "moodis_device_id";

function random(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function getDeviceId(): Promise<string> {
  const cached = kv.get(KEY);
  if (cached) return cached;
  let id: string | null = null;
  try {
    if (Platform.OS === "android") id = Application.getAndroidId();
    else if (Platform.OS === "ios") id = await Application.getIosIdForVendorAsync();
  } catch {
    id = null;
  }
  const value = id && id.length >= 8 ? `${Platform.OS}-${id}` : `${Platform.OS}-${random()}`;
  kv.set(KEY, value);
  return value;
}
