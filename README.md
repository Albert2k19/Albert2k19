# Moodis

AI stylist untuk lemari dan gaya Indonesia: **Temukan → Cocokkan → Coba → Beli**.
Dibangun sesuai proposal: Inspo lokal, Lemari digital, AI stylist (scan screenshot + chat),
virtual try-on di avatar, Buat outfit, Planner mingguan, Moodis+, dan undang teman.

## Struktur

```
apps/api        API: Cloudflare Workers + Hono, Drizzle + Postgres (Neon) + pgvector, R2, Queues, Better Auth
apps/mobile     Aplikasi: Expo SDK 57 + Expo Router (Android, iOS, web)
packages/shared Taksonomi, kuota & harga, format Rupiah/WIB, skema validasi, tipe DTO
services/vision Layanan GPU di Modal: SAM 3, BiRefNet, SigLIP2, kolase
```

## Menjalankan di laptop (tanpa akun & API key apa pun)

Butuh Node 22+ dan pnpm 10.

```bash
pnpm install
pnpm dev:api        # API di http://localhost:8787 (Postgres PGlite di memori, AI mode "mock")
pnpm dev:mobile     # Expo: tekan "w" untuk web, atau scan QR dengan Expo Go / development build
```

Mode **mock** menjalankan seluruh alur (tag otomatis, potong latar, scan, outfit, try-on, stylist)
dengan hasil ilustrasi deterministik, jadi semua layar bisa dicoba tanpa biaya AI.
Di mode pengembangan, layar masuk menampilkan form email + kata sandi (tombol "Masuk / daftar") selain Google/Apple.
Data tetap tersimpan antar-restart bila menjalankan `PGLITE_DIR=.data pnpm dev:api`.

Panel admin (kurasi inspo, katalog, pencairan komisi, biaya AI): http://localhost:8787/admin, token `dev-admin`.

### Tes

```bash
pnpm test        # 26 tes API end-to-end + tes paket shared
pnpm typecheck
```

## Ke produksi

Isi akun/kunci berikut, lalu ganti placeholder `GANTI...` di `apps/api/wrangler.jsonc`.

| Layanan | Untuk apa | Variabel |
|---|---|---|
| Neon Postgres + Cloudflare Hyperdrive | database (aktifkan ekstensi `vector`) | `hyperdrive.id` |
| Cloudflare R2, Queues | foto & antrean job | `moodis-media`, `moodis-jobs`, `moodis-jobs-dlq` |
| Better Auth | sesi login | `BETTER_AUTH_SECRET`, `MEDIA_SIGNING_SECRET` |
| Google & Apple Sign-In | login | `GOOGLE_CLIENT_ID/SECRET`, `APPLE_CLIENT_ID/SECRET` |
| Gemini | tag item, deteksi screenshot, stylist | `GEMINI_API_KEY`, `GEMINI_MODEL` |
| fal | try-on & avatar (fallback otomatis bila diblokir filter) | `FAL_KEY`, `FAL_TRYON_MODEL`, `FAL_FALLBACK_MODEL` |
| Modal | segmentasi, potong latar, embedding | `MODAL_VISION_URL`, `MODAL_TOKEN` |
| Shopee Affiliate | katalog & link afiliasi | `SHOPEE_APP_ID`, `SHOPEE_SECRET` |
| RevenueCat | langganan Moodis+ & paket try-on | `REVENUECAT_WEBHOOK_AUTH`; app: `EXPO_PUBLIC_REVENUECAT_*` |
| Expo push | notifikasi try-on selesai | `EXPO_ACCESS_TOKEN` |
| Admin | panel admin | `ADMIN_TOKEN` |

```bash
cd apps/api
npx drizzle-kit migrate                     # DATABASE_URL=... (Neon)
npx wrangler secret put BETTER_AUTH_SECRET  # ulangi untuk setiap rahasia di atas
npx wrangler deploy

modal secret create moodis-vision VISION_TOKEN=<token sama dengan MODAL_TOKEN>
modal deploy services/vision/app.py

cd apps/mobile
eas build --platform all                    # atur EXPO_PUBLIC_API_URL=https://api.moodis.id
```

Di RevenueCat buat produk `moodis_plus_monthly`, `moodis_plus_yearly` (entitlement `plus`) dan
`moodis_tryon_pack_40`, lalu arahkan webhook ke `https://api.moodis.id/webhooks/revenuecat`
dengan header Authorization sama dengan `REVENUECAT_WEBHOOK_AUTH`.

## Yang perlu dicek saat memasang layanan asli

Bagian ini belum bisa diuji tanpa akun Anda, jadi nama/format bisa perlu disesuaikan:

- ID model fal (`fal-ai/gpt-image-2.5/edit`, `fal-ai/nano-banana-2/edit`) dan parameternya. Bisa diganti lewat variabel tanpa ubah kode.
- Skema GraphQL Shopee Affiliate (`productOfferV2`) dan cara tanda tangannya (`src/external/shopee.ts`).
- Nama model Gemini (`GEMINI_MODEL`).
- `services/vision/app.py`: SAM 3 di Hugging Face bersifat gated (perlu persetujuan lisensi + token HF); bila tidak tersedia, segmentasi otomatis memakai BiRefNet saja.
- Teks kebijakan privasi di aplikasi adalah ringkasan; tinjau dengan konsultan hukum (UU PDP) sebelum rilis.

## Aturan produk yang sudah diterapkan

- Kuota Gratis vs Moodis+ (slide 17), hitungan harian memakai WIB. Try-on dipotong hanya bila berhasil, hasil di-cache per avatar + kombinasi item, ulang gratis maksimal 3 kali.
- Try-on di avatar Moodis gratis dan dipakai bersama (hanya item katalog).
- Persetujuan pemrosesan foto + usia 18+ wajib sebelum foto apa pun diunggah. Pengguna bisa menghapus semua foto atau akun.
- Link beli selalu lewat `go.moodis.id/<item>` (klik dicatat), tidak pernah link Shopee mentah.
- Undang teman: teman +10 try-on, pengundang Rp15.000 saat pembayaran pertama teman, satu perangkat satu akun, batas komisi harian, pencairan minimal Rp50.000.
- Setiap panggilan AI dicatat di `ai_ledger` (biaya per tugas terlihat di panel admin).
