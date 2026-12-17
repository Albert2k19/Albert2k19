/** Better Auth (web): token bearer di localStorage. */
import { createAuthClient } from "better-auth/react";
import { API_URL } from "./config";

const TOKEN_KEY = "moodis_token";
const ls = () => (typeof window !== "undefined" ? window.localStorage : undefined);

export const authClient = createAuthClient({
  baseURL: API_URL,
  basePath: "/api/auth",
  fetchOptions: {
    auth: { type: "Bearer", token: () => ls()?.getItem(TOKEN_KEY) ?? "" },
    onSuccess: (ctx) => {
      const token = ctx.response.headers.get("set-auth-token");
      if (token) ls()?.setItem(TOKEN_KEY, token);
    },
  },
});

export async function authHeaders(): Promise<Record<string, string>> {
  const token = ls()?.getItem(TOKEN_KEY);
  return token ? { authorization: `Bearer ${token}` } : {};
}

export function clearLocalSession() {
  ls()?.removeItem(TOKEN_KEY);
}
