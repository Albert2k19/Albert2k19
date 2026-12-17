/** Better Auth (native): sesi disimpan aman di SecureStore. */
import { expoClient } from "@better-auth/expo/client";
import { createAuthClient } from "better-auth/react";
import * as SecureStore from "expo-secure-store";
import { API_URL } from "./config";

export const authClient = createAuthClient({
  baseURL: API_URL,
  basePath: "/api/auth",
  plugins: [expoClient({ scheme: "moodis", storagePrefix: "moodis", storage: SecureStore })],
});

/** Header otentikasi untuk memanggil API Moodis. */
export async function authHeaders(): Promise<Record<string, string>> {
  const cookie = await authClient.getCookie();
  return cookie ? { cookie } : {};
}

export function clearLocalSession() {
  // expoClient membersihkan cookie saat signOut
}
