import { createLocalRuntime, type LocalRuntimeOptions } from "../local/runtime";

/** PNG 1x1 dengan byte pembeda agar tag mock berbeda per gambar. */
export function pngDataUrl(seed: number): string {
  const base = Uint8Array.from(
    atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="),
    (c) => c.charCodeAt(0),
  );
  const extra = new Uint8Array(64).map((_, i) => (seed * 31 + i * 7) & 255);
  const all = new Uint8Array(base.length + extra.length);
  all.set(base);
  all.set(extra, base.length);
  let bin = "";
  for (const b of all) bin += String.fromCharCode(b);
  return `data:image/png;base64,${btoa(bin)}`;
}

export async function setup(opts: LocalRuntimeOptions = {}) {
  const rt = await createLocalRuntime(opts);
  const base = "http://localhost:8787";

  async function call(path: string, init: { method?: string; body?: unknown; token?: string; headers?: Record<string, string> } = {}) {
    const res = await rt.app.request(`${base}${path}`, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: {
        ...(init.body ? { "content-type": "application/json" } : {}),
        ...(init.token ? { authorization: `Bearer ${init.token}` } : {}),
        ...init.headers,
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    return { status: res.status, json, headers: res.headers };
  }

  async function signUp(email: string, name = "Sari Pengguna", opts: { consent?: boolean } = {}) {
    const res = await call("/api/auth/sign-up/email", { body: { email, password: "rahasia123", name } });
    if (res.status !== 200) throw new Error(`sign-up gagal: ${res.status} ${JSON.stringify(res.json)}`);
    const token = res.headers.get("set-auth-token");
    if (!token) throw new Error("token tidak ada");
    if (opts.consent !== false) {
      await call("/v1/me/consent", { token, body: { photoProcessing: true, ageConfirmed: true } });
    }
    const me = await call("/v1/me", { token });
    return { token, id: me.json.id as string, me: me.json };
  }

  async function ready(token: string) {
    await call("/v1/me/consent", { token, body: { photoProcessing: true, ageConfirmed: true } });
    const r = await call("/v1/avatar", { token, body: { photo: pngDataUrl(999) } });
    if (r.status !== 202) throw new Error(`avatar gagal ${JSON.stringify(r.json)}`);
  }

  return { rt, call, signUp, ready };
}
