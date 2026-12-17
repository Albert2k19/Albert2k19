import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PLAN_LIMITS, PLANNER_UNLOCK_ITEMS, REFERRAL } from "@moodis/shared";
import { pngDataUrl, setup } from "./helpers";

type Ctx = Awaited<ReturnType<typeof setup>>;
let t: Ctx;

beforeAll(async () => {
  t = await setup();
});
afterAll(async () => {
  await t.rt.close();
});

describe("auth & profil", () => {
  it("menolak tanpa login", async () => {
    const r = await t.call("/v1/me");
    expect(r.status).toBe(401);
    expect(r.json.error.code).toBe("UNAUTHORIZED");
  });

  it("membuat profil otomatis dengan kode referral dan kuota gratis", async () => {
    const u = await t.signUp("profil@contoh.id");
    expect(u.me.plan).toBe("free");
    expect(u.me.referralCode).toMatch(/^[A-Z0-9]{8}$/);
    expect(u.me.avatar.status).toBe("none");
    expect(u.me.quota.tryon).toMatchObject({ used: 0, limit: 3, remaining: 3, period: "lifetime" });
    expect(u.me.quota.wardrobe.limit).toBe(30);
    expect(u.me.plannerUnlocked).toBe(false);
  });

  it("wajib persetujuan sebelum avatar dibuat (UU PDP)", async () => {
    const u = await t.signUp("consent@contoh.id", undefined, { consent: false });
    for (const [path, body] of [
      ["/v1/items", { photo: pngDataUrl(2) }],
      ["/v1/scan", { screenshot: pngDataUrl(3) }],
      ["/v1/gallery-scans", { count: 2 }],
    ] as const) {
      const blocked = await t.call(path, { token: u.token, body });
      expect(blocked.status).toBe(412);
    }
    const r = await t.call("/v1/avatar", { token: u.token, body: { photo: pngDataUrl(1) } });
    expect(r.status).toBe(412);
    expect(r.json.error.code).toBe("CONSENT_REQUIRED");
    const bad = await t.call("/v1/me/consent", { token: u.token, body: { photoProcessing: false, ageConfirmed: true } });
    expect(bad.status).toBe(400);
    await t.ready(u.token);
    const me = await t.call("/v1/me", { token: u.token });
    expect(me.json.consentAt).not.toBeNull();
    expect(me.json.avatar.status).toBe("ready");
    expect(me.json.avatar.url).toContain("/media/u/");
  });

  it("menolak gambar yang bukan data URL gambar", async () => {
    const u = await t.signUp("badimg@contoh.id");
    const r = await t.call("/v1/items", { token: u.token, body: { photo: "data:text/plain;base64,aGFsbw==" } });
    expect(r.status).toBe(400);
    expect(r.json.error.code).toBe("VALIDATION");
  });
});

describe("media bertanda tangan", () => {
  it("menyajikan media dengan tanda tangan sah dan menolak yang diubah", async () => {
    const u = await t.signUp("media@contoh.id");
    await t.ready(u.token);
    const me = await t.call("/v1/me", { token: u.token });
    const url = new URL(me.json.avatar.url);
    const ok = await t.rt.app.request(url.toString());
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-security-policy")).toContain("sandbox");
    url.searchParams.set("s", "0".repeat(32));
    const bad = await t.rt.app.request(url.toString());
    expect(bad.status).toBe(403);
  });
});

describe("lemari digital", () => {
  it("memproses foto jadi item siap pakai dengan tag, cutout, dan bisa dikoreksi", async () => {
    const u = await t.signUp("lemari@contoh.id");
    const r = await t.call("/v1/items", { token: u.token, body: { photo: pngDataUrl(7) } });
    expect(r.status).toBe(201);
    const id = r.json.item.id;
    const got = await t.call(`/v1/items/${id}`, { token: u.token });
    expect(got.json.item.status).toBe("ready");
    expect(got.json.item.cutoutUrl).toBeTruthy();
    expect(got.json.item.colors.length).toBeGreaterThan(0);

    const patched = await t.call(`/v1/items/${id}`, {
      token: u.token,
      method: "PATCH",
      body: { name: "Kemeja batik ayah", category: "atasan", pattern: "batik", colors: ["coklat"] },
    });
    expect(patched.status).toBe(200);
    expect(patched.json.item).toMatchObject({ name: "Kemeja batik ayah", pattern: "batik", colors: ["coklat"] });
    // Koreksi tidak tertimpa saat diproses ulang
    const again = await t.call(`/v1/items/${id}`, { token: u.token });
    expect(again.json.item.name).toBe("Kemeja batik ayah");

    const list = await t.call("/v1/items?category=atasan", { token: u.token });
    expect(list.json.items.map((i: { id: string }) => i.id)).toContain(id);

    const del = await t.call(`/v1/items/${id}`, { token: u.token, method: "DELETE" });
    expect(del.status).toBe(200);
    expect((await t.call(`/v1/items/${id}`, { token: u.token })).status).toBe(404);
  });

  it("tidak bisa membaca item lemari orang lain", async () => {
    const a = await t.signUp("pemilik@contoh.id");
    const b = await t.signUp("tetangga@contoh.id");
    const r = await t.call("/v1/items", { token: a.token, body: { photo: pngDataUrl(8) } });
    const peek = await t.call(`/v1/items/${r.json.item.id}`, { token: b.token });
    expect(peek.status).toBe(404);
    const del = await t.call(`/v1/items/${r.json.item.id}`, { token: b.token, method: "DELETE" });
    expect(del.status).toBe(404);
  });

  it("membatasi lemari gratis 30 item", async () => {
    const u = await t.signUp("penuh@contoh.id");
    for (let i = 0; i < PLAN_LIMITS.free.wardrobeItems!; i++) {
      const r = await t.call("/v1/items", { token: u.token, body: { photo: pngDataUrl(100 + i) } });
      expect(r.status).toBe(201);
    }
    const over = await t.call("/v1/items", { token: u.token, body: { photo: pngDataUrl(500) } });
    expect(over.status).toBe(429);
    expect(over.json.error.message).toContain("30");
  });

  it("pindai galeri gratis hanya sekali dan maks 50 foto", async () => {
    const u = await t.signUp("galeri@contoh.id");
    const tooMany = await t.call("/v1/gallery-scans", { token: u.token, body: { count: 51 } });
    expect(tooMany.status).toBe(400);
    const s = await t.call("/v1/gallery-scans", { token: u.token, body: { count: 2 } });
    expect(s.status).toBe(201);
    const up = await t.call("/v1/items", { token: u.token, body: { photo: pngDataUrl(61), galleryScanId: s.json.scanId } });
    expect(up.status).toBe(201);
    const fake = await t.call("/v1/items", { token: u.token, body: { photo: pngDataUrl(62), galleryScanId: "gsc_palsu" } });
    expect(fake.status).toBe(403);
    const second = await t.call("/v1/gallery-scans", { token: u.token, body: { count: 2 } });
    expect(second.status).toBe(402);
  });
});

describe("inspo lokal", () => {
  it("menampilkan kartu kurasi dengan item yang bisa dibeli lewat link Moodis", async () => {
    const u = await t.signUp("inspo@contoh.id");
    const r = await t.call("/v1/inspo", { token: u.token });
    expect(r.json.cards.length).toBeGreaterThanOrEqual(6);
    const card = r.json.cards[0];
    expect(card.itemCount).toBeGreaterThan(0);
    expect(card.minPriceIdr).toBeGreaterThan(0);
    expect(card.items[0].buyUrl).toMatch(/\/go\/cat_demo_/);
    const kond = await t.call("/v1/inspo?occasion=kondangan", { token: u.token });
    expect(kond.json.cards.every((c: { occasion: string }) => c.occasion === "kondangan")).toBe(true);

    const save = await t.call(`/v1/inspo/${card.id}/save`, { token: u.token, method: "POST" });
    expect(save.json.saved).toBe(true);
    expect((await t.call("/v1/inspo/saved", { token: u.token })).json.cards).toHaveLength(1);
    const unsave = await t.call(`/v1/inspo/${card.id}/save`, { token: u.token, method: "POST" });
    expect(unsave.json.saved).toBe(false);
  });

  it("redirect affiliate mencatat klik lalu mengarah ke link toko", async () => {
    const r = await t.rt.app.request("http://localhost:8787/go/cat_demo_blouse_sage?p=inspo");
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toContain("shopee.co.id");
    const rows = await t.rt.pg.query<{ n: number }>("select count(*)::int as n from affiliate_clicks where item_id = 'cat_demo_blouse_sage'");
    expect(rows.rows[0]!.n).toBeGreaterThan(0);
    const unknown = await t.rt.app.request("http://localhost:8787/go/tidak_ada");
    expect(unknown.headers.get("location")).toBe("https://moodis.id");
  });
});

describe("virtual try-on", () => {
  it("butuh avatar untuk try-on avatar sendiri", async () => {
    const u = await t.signUp("noavatar@contoh.id");
    await t.call("/v1/me/consent", { token: u.token, body: { photoProcessing: true, ageConfirmed: true } });
    const r = await t.call("/v1/tryon", { token: u.token, body: { itemIds: ["cat_demo_blouse_sage"] } });
    expect(r.status).toBe(412);
    expect(r.json.error.code).toBe("AVATAR_REQUIRED");
  });

  it("memotong kuota hanya saat berhasil, cache kombinasi sama, ulang gratis, dan berhenti di 3", async () => {
    const u = await t.signUp("tryon@contoh.id");
    await t.ready(u.token);
    const first = await t.call("/v1/tryon", {
      token: u.token,
      body: { itemIds: ["cat_demo_pashmina", "cat_demo_blouse_sage", "cat_demo_rok_plisket", "cat_demo_tas_hitam"], occasion: "kondangan" },
    });
    expect(first.status).toBe(202);
    const done = await t.call(`/v1/tryon/${first.json.id}`, { token: u.token });
    expect(done.json.status).toBe("succeeded");
    expect(done.json.imageUrl).toContain("/media/");
    expect(done.json.missingItems).toHaveLength(4);
    expect(done.json.remaining).toBe(2);

    // Kombinasi sama (urutan beda) → cache, tanpa memotong kuota
    const cached = await t.call("/v1/tryon", {
      token: u.token,
      body: { itemIds: ["cat_demo_tas_hitam", "cat_demo_rok_plisket", "cat_demo_blouse_sage", "cat_demo_pashmina"] },
    });
    expect(cached.json.cached).toBe(true);
    expect(cached.json.id).toBe(first.json.id);
    expect(cached.json.remaining).toBe(2);

    // Ulang gratis
    const retry = await t.call(`/v1/tryon/${first.json.id}/retry`, { token: u.token, body: { reason: "lengan kurang pas" } });
    expect(retry.status).toBe(202);
    expect((await t.call(`/v1/tryon/${retry.json.id}`, { token: u.token })).json.status).toBe("succeeded");
    expect((await t.call("/v1/me", { token: u.token })).json.quota.tryon.remaining).toBe(2);

    await t.call("/v1/tryon", { token: u.token, body: { itemIds: ["cat_demo_kemeja_putih"] } });
    await t.call("/v1/tryon", { token: u.token, body: { itemIds: ["cat_demo_kaos_hitam"] } });
    const over = await t.call("/v1/tryon", { token: u.token, body: { itemIds: ["cat_demo_jeans"] } });
    expect(over.status).toBe(429);
    expect(over.json.error.code).toBe("QUOTA_EXCEEDED");

    const history = await t.call("/v1/tryon", { token: u.token });
    expect(history.json.tryons.length).toBe(4);
  });

  it("menolak dua item dengan kategori sama", async () => {
    const u = await t.signUp("dobel@contoh.id");
    await t.ready(u.token);
    const r = await t.call("/v1/tryon", { token: u.token, body: { itemIds: ["cat_demo_blouse_sage", "cat_demo_kemeja_putih"] } });
    expect(r.status).toBe(400);
  });

  it("avatar Moodis gratis dan dipakai ulang semua pengguna", async () => {
    const a = await t.signUp("moodisav1@contoh.id");
    const b = await t.signUp("moodisav2@contoh.id");
    const ra = await t.call("/v1/tryon", { token: a.token, body: { itemIds: ["cat_demo_dress_parang", "cat_demo_flat"], avatar: "moodis" } });
    expect(ra.status).toBe(202);
    const rb = await t.call("/v1/tryon", { token: b.token, body: { itemIds: ["cat_demo_flat", "cat_demo_dress_parang"], avatar: "moodis" } });
    expect(rb.json.id).toBe(ra.json.id);
    expect(rb.json.cached).toBe(true);
    const own = await t.call("/v1/items", { token: a.token, body: { photo: pngDataUrl(77) } });
    const bad = await t.call("/v1/tryon", { token: a.token, body: { itemIds: [own.json.item.id], avatar: "moodis" } });
    expect(bad.status).toBe(400);
  });

  it("ditolak filter keamanan → otomatis ke model cadangan", async () => {
    const u = await t.signUp("safety@contoh.id");
    await t.ready(u.token);
    const it1 = await t.call("/v1/items", { token: u.token, body: { photo: pngDataUrl(300) } });
    await t.call(`/v1/items/${it1.json.item.id}`, {
      token: u.token,
      method: "PATCH",
      body: { name: "__MOCK_SAFETY_BLOCK__", category: "atasan" },
    });
    const r = await t.call("/v1/tryon", { token: u.token, body: { itemIds: [it1.json.item.id] } });
    const got = await t.call(`/v1/tryon/${r.json.id}`, { token: u.token });
    expect(got.json.status).toBe("succeeded");
    expect(got.json.provider).toContain("mock-nano-banana");
  });
});

describe("scan & buat outfit", () => {
  it("scan screenshot memisahkan item, cek lemari, dan cari yang mirip; kuota 3/hari", async () => {
    const u = await t.signUp("scan@contoh.id");
    const r = await t.call("/v1/scan", { token: u.token, body: { screenshot: pngDataUrl(42) } });
    expect(r.status).toBe(201);
    expect(r.json.detected.length).toBeGreaterThanOrEqual(4);
    for (const d of r.json.detected) {
      expect(d.similar.length).toBeGreaterThan(0);
      expect(d.similar.every((s: { category: string }) => s.category === d.category)).toBe(true);
    }
    const again = await t.call(`/v1/scan/${r.json.id}`, { token: u.token });
    expect(again.json.detected.length).toBe(r.json.detected.length);
    await t.call("/v1/scan", { token: u.token, body: { screenshot: pngDataUrl(43) } });
    await t.call("/v1/scan", { token: u.token, body: { screenshot: pngDataUrl(44) } });
    const over = await t.call("/v1/scan", { token: u.token, body: { screenshot: pngDataUrl(45) } });
    expect(over.status).toBe(429);
  });

  it("buat outfit menghasilkan 3 outfit berskor dari item awal + katalog", async () => {
    const u = await t.signUp("outfit@contoh.id");
    const r = await t.call("/v1/outfits/generate", {
      token: u.token,
      body: { anchorItemId: "cat_demo_dress_parang", occasion: "kondangan", style: "klasik", wardrobeOnly: false },
    });
    expect(r.status).toBe(200);
    expect(r.json.outfits).toHaveLength(3);
    for (const o of r.json.outfits) {
      expect(o.score).toBeGreaterThanOrEqual(50);
      expect(o.score).toBeLessThanOrEqual(99);
      expect(o.items[0].id).toBe("cat_demo_dress_parang");
      const cats = o.items.map((i: { category: string }) => i.category);
      expect(new Set(cats).size).toBe(cats.length);
      expect(cats).toContain("sepatu");
    }
    const ids = r.json.outfits.map((o: { items: Array<{ id: string }> }) => o.items.map((i) => i.id).sort().join());
    expect(new Set(ids).size).toBe(3);
  });

  it("'Lemariku saja' dengan lemari kosong memberi pesan jelas", async () => {
    const u = await t.signUp("kosong@contoh.id");
    const r = await t.call("/v1/outfits/generate", { token: u.token, body: { occasion: "ngantor", style: "minimalis", wardrobeOnly: true } });
    expect(r.status).toBe(400);
    expect(r.json.error.message).toContain("Lemariku saja");
  });
});

describe("AI stylist", () => {
  it("membalas dengan saran item dan dibatasi 10 pesan per hari", async () => {
    const u = await t.signUp("stylist@contoh.id");
    const r = await t.call("/v1/stylist/messages", { token: u.token, body: { message: "Outfit buat kondangan sabtu ini apa ya?" } });
    expect(r.status).toBe(201);
    expect(r.json.messages).toHaveLength(2);
    expect(r.json.messages[1].role).toBe("assistant");
    expect(r.json.messages[1].content).toContain("kondangan");
    expect(r.json.messages[1].items.length).toBeGreaterThan(0);
    for (let i = 1; i < PLAN_LIMITS.free.stylistDaily; i++) {
      expect((await t.call("/v1/stylist/messages", { token: u.token, body: { message: `halo ${i}` } })).status).toBe(201);
    }
    const over = await t.call("/v1/stylist/messages", { token: u.token, body: { message: "lagi" } });
    expect(over.status).toBe(429);
    const hist = await t.call("/v1/stylist/messages", { token: u.token });
    expect(hist.json.messages).toHaveLength(PLAN_LIMITS.free.stylistDaily * 2);
  });
});

describe("planner mingguan", () => {
  it("terkunci sampai lemari berisi 10 item, lalu bisa merencanakan dan dibuatkan outfit", async () => {
    const u = await t.signUp("planner@contoh.id");
    const locked = await t.call("/v1/planner", { token: u.token });
    expect(locked.status).toBe(403);
    for (let i = 0; i < PLANNER_UNLOCK_ITEMS; i++) {
      await t.call("/v1/items", { token: u.token, body: { photo: pngDataUrl(700 + i) } });
    }
    // pastikan ada atasan, bawahan, dan sepatu di lemari
    const list = await t.call("/v1/items", { token: u.token });
    const want = ["atasan", "bawahan", "sepatu"] as const;
    for (const [i, cat] of want.entries()) {
      await t.call(`/v1/items/${list.json.items[i].id}`, { token: u.token, method: "PATCH", body: { category: cat, occasions: ["ngantor"] } });
    }
    const week = await t.call("/v1/planner", { token: u.token });
    expect(week.status).toBe(200);
    expect(week.json.days).toHaveLength(7);
    const date = week.json.days[0].date;
    const put = await t.call("/v1/planner", { token: u.token, method: "PUT", body: { date, title: "Rapat klien", occasion: "ngantor" } });
    expect(put.json.days[0].entry.title).toBe("Rapat klien");
    const sug = await t.call("/v1/planner/suggest", { token: u.token, body: { date } });
    expect(sug.status).toBe(200);
    expect(sug.json.days[0].entry.items.length).toBeGreaterThanOrEqual(3);
    const me = await t.call("/v1/me", { token: u.token });
    expect(me.json.plannerUnlocked).toBe(true);
  });
});

describe("Moodis+ & referral", () => {
  const rc = (event: Record<string, unknown>) =>
    t.rt.app.request("http://localhost:8787/webhooks/revenuecat", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer dev-revenuecat" },
      body: JSON.stringify({ event }),
    });

  it("kode undangan: bonus 10 try-on, anti-kecurangan, komisi Rp15.000 saat tagihan pertama", async () => {
    const inviter = await t.signUp("pengundang@contoh.id");
    await t.call("/v1/me/device", { token: inviter.token, body: { deviceId: "device-pengundang-1" } });
    const friend = await t.signUp("teman@contoh.id");

    const self = await t.call("/v1/referral/redeem", { token: inviter.token, body: { code: inviter.me.referralCode, deviceId: "device-pengundang-1" } });
    expect(self.status).toBe(403);
    const sameDevice = await t.call("/v1/referral/redeem", { token: friend.token, body: { code: inviter.me.referralCode, deviceId: "device-pengundang-1" } });
    expect(sameDevice.status).toBe(403);
    const bad = await t.call("/v1/referral/redeem", { token: friend.token, body: { code: "ZZZZZZZZ", deviceId: "device-teman-1" } });
    expect(bad.status).toBe(404);

    const ok = await t.call("/v1/referral/redeem", { token: friend.token, body: { code: inviter.me.referralCode.toLowerCase(), deviceId: "device-teman-1" } });
    expect(ok.status).toBe(200);
    expect(ok.json.bonusTryons).toBe(REFERRAL.inviteeBonusTryons);
    const twice = await t.call("/v1/referral/redeem", { token: friend.token, body: { code: inviter.me.referralCode, deviceId: "device-teman-1" } });
    expect(twice.status).toBe(409);
    const fme = await t.call("/v1/me", { token: friend.token });
    expect(fme.json.quota.tryon.remaining).toBe(3 + REFERRAL.inviteeBonusTryons);

    // Uji coba gratis tidak memberi komisi; tagihan pertama memberi
    let res = await rc({ id: "evt_1", type: "INITIAL_PURCHASE", app_user_id: friend.id, product_id: "moodis_plus_monthly", period_type: "TRIAL", expiration_at_ms: Date.now() + 7 * 86_400_000 });
    expect(res.status).toBe(200);
    expect((await t.call("/v1/referral", { token: inviter.token })).json.balanceIdr).toBe(0);
    res = await rc({ id: "evt_2", type: "RENEWAL", app_user_id: friend.id, product_id: "moodis_plus_monthly", is_trial_conversion: true, expiration_at_ms: Date.now() + 30 * 86_400_000 });
    expect(((await res.json()) as { result: string }).result).toBe("processed");
    const dup = await rc({ id: "evt_2", type: "RENEWAL", app_user_id: friend.id, product_id: "moodis_plus_monthly", is_trial_conversion: true });
    expect(((await dup.json()) as { result: string }).result).toBe("duplicate");

    const ref = await t.call("/v1/referral", { token: inviter.token });
    expect(ref.json).toMatchObject({ balanceIdr: REFERRAL.commissionIdr, invitedCount: 1, subscribedCount: 1, canPayout: false });
    const payout = await t.call("/v1/referral/payout", { token: inviter.token, body: { ewallet: "dana", accountNumber: "081234567890" } });
    expect(payout.status).toBe(403);

    const fplus = await t.call("/v1/me", { token: friend.token });
    expect(fplus.json.plan).toBe("plus");
    expect(fplus.json.quota.tryon).toMatchObject({ limit: 100, period: "month" });
    expect(fplus.json.quota.wardrobe.limit).toBeNull();
  });

  it("paket +40 try-on dan berakhirnya langganan", async () => {
    const u = await t.signUp("paket@contoh.id");
    await rc({ id: "evt_pack", type: "NON_RENEWING_PURCHASE", app_user_id: u.id, product_id: "moodis_tryon_pack_40" });
    expect((await t.call("/v1/me", { token: u.token })).json.quota.tryon.remaining).toBe(43);
    await rc({ id: "evt_sub", type: "INITIAL_PURCHASE", app_user_id: u.id, product_id: "moodis_plus_yearly:annual", period_type: "NORMAL", expiration_at_ms: Date.now() + 365 * 86_400_000 });
    expect((await t.call("/v1/me", { token: u.token })).json.plan).toBe("plus");
    await rc({ id: "evt_exp", type: "EXPIRATION", app_user_id: u.id, product_id: "moodis_plus_yearly" });
    expect((await t.call("/v1/me", { token: u.token })).json.plan).toBe("free");
  });

  it("menolak webhook tanpa rahasia yang benar", async () => {
    const r = await t.rt.app.request("http://localhost:8787/webhooks/revenuecat", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer salah" },
      body: JSON.stringify({ event: { id: "x", type: "RENEWAL", app_user_id: "x" } }),
    });
    expect(r.status).toBe(401);
  });
});

describe("hapus data", () => {
  it("menghapus semua foto dan akun", async () => {
    const u = await t.signUp("hapus@contoh.id");
    await t.ready(u.token);
    await t.call("/v1/items", { token: u.token, body: { photo: pngDataUrl(901) } });
    const keysBefore = [...t.rt.blob.map.keys()].filter((k) => k.startsWith(`u/${u.id}/`));
    expect(keysBefore.length).toBeGreaterThan(0);
    const del = await t.call("/v1/me/photos", { token: u.token, method: "DELETE" });
    expect(del.status).toBe(200);
    expect([...t.rt.blob.map.keys()].filter((k) => k.startsWith(`u/${u.id}/`))).toHaveLength(0);
    const me = await t.call("/v1/me", { token: u.token });
    expect(me.json.avatar.status).toBe("none");
    expect(me.json.quota.wardrobe.count).toBe(0);
    expect((await t.call("/v1/me", { token: u.token, method: "DELETE" })).status).toBe(200);
    expect((await t.call("/v1/me", { token: u.token })).status).toBe(401);
  });
});

describe("admin", () => {
  it("melindungi API admin dengan token dan menampilkan biaya AI", async () => {
    const no = await t.rt.app.request("http://localhost:8787/admin/api/summary");
    expect(no.status).toBe(401);
    const r = await t.rt.app.request("http://localhost:8787/admin/api/summary", { headers: { authorization: "Bearer dev-admin" } });
    expect(r.status).toBe(200);
    const s = (await r.json()) as { users: number; byTask: Array<{ task: string; costIdr: number }> };
    expect(s.users).toBeGreaterThan(0);
    expect(s.byTask.find((b) => b.task === "tryon")?.costIdr).toBeGreaterThan(0);
    const html = await t.rt.app.request("http://localhost:8787/admin");
    expect(await html.text()).toContain("Moodis Admin");
  });
});
