# govista — Revamp UI "Refined Navy, elevated" + OpenWA WhatsApp + Menu Market (TradingView)

- **Tanggal:** 2026-06-21
- **Branch kerja:** `feat/ui-revamp-openwa-market` (off `dev`)
- **Prinsip utama:** REVAMP VISUAL SAJA — flow bisnis, UX, route, field, copy, dan logika tidak berubah. Fitur baru (Market) bersifat additive.

---

## 1. Migrasi notifikasi WhatsApp → OpenWA gateway

OpenWA = gateway WhatsApp (NestJS + Baileys) milik user, LIVE di `https://openwa.tanurtourv2.com`
(server sama dengan govista: `139.59.119.137`, pm2 `openwa` :2785).

**Kontrak (terverifikasi dari Swagger live):**
- `POST {OPENWA_BASE_URL}/sessions/{session}/messages/send-text`
- Header: `X-API-Key: <master key>`
- Body JSON: `{ chatId: "628xxxx@c.us", text }` (text maks 4096 char)
- Format chatId individu: `<E164 tanpa +>@c.us`

**Perubahan kode (ikut pola adapter Fonnte/Twilio yang sudah ada):**
1. `lib/whatsapp/openwa.ts` — `class OpenWA` dengan `isConfigured` + `send(phone, message)`.
   - Normalisasi telp: strip non-digit → pastikan prefix `62` → `@c.us`.
   - **Tidak silent-skip** (seperti Twilio): jika provider openwa terpilih tapi creds kosong/salah → throw, sampai ke `NotificationService` log dengan prefix `[openwa]`.
   - Timeout fetch (AbortController ~10s) supaya flow notifikasi tidak menggantung.
2. `lib/whatsapp/index.ts` — tambah `"openwa"` ke union `WhatsAppProvider`, kelas `OpenWAAdapter`, case di factory `WhatsApp.client()`.
3. `lib/env.ts` — `WA_PROVIDER` enum tambah `"openwa"`; env baru:
   - `OPENWA_BASE_URL` (default `http://127.0.0.1:2785/api` untuk produksi same-box; dokumentasikan alternatif `https://openwa.tanurtourv2.com/api`)
   - `OPENWA_API_KEY` (X-API-Key master key)
   - `OPENWA_SESSION` (id/nama session yang dipakai mengirim)
   - **`WA_PROVIDER` default = `openwa`** (keputusan user 2026-06-21). Fonnte/Twilio tetap tersedia sebagai opsi switch.
4. `pages/admin/whatsapp-test.tsx` + `pages/api/admin/whatsapp/test.ts` — UI sudah baca `wa.provider`, pastikan opsi/label `openwa` rapi (provider aktif + configured status).
5. `.env.local` server — user set creds OpenWA (`OPENWA_API_KEY`, `OPENWA_SESSION`, opsional `OPENWA_BASE_URL`). Nilai rahasia tidak disimpan ke memori/echo. Kalau creds kosong, adapter throw (tidak silent) supaya ketahuan saat smoke test.

**Verifikasi:** `npm run build` lolos; smoke test kirim via `/admin/whatsapp-test` (manual oleh user di server setelah set creds).

---

## 2. Bahasa desain "Refined Navy, elevated"

Pertahankan identitas, naikkan kelas ke private-wealth. **Tanpa dark-mode toggle** (tetap light "calm institutional").

- **Palette:** tetap `navy-{50..950}` + `accent2-{50..900}`. Tambah set semantik *signal* terkontrol untuk badge/data: emerald (positif), rose (negatif), amber (warning), sky (info). Latar near-white + ambient field lebih kaya (multi-orb radial halus + grain), honor `prefers-reduced-motion`.
- **Tipografi:** tetap **Inter** (UI/body) + **JetBrains Mono** (angka tabular). Naikkan tier display (jump hierarki lebih besar, tracking lebih rapat), gaya *eyebrow* (uppercase tracked) untuk section label. Tanpa font baru.
- **Surface / elevation ladder:** e0 flat → e1 card → e2 glass panel → e3 floating/dialog. Glass berlapis (hairline highlight atas + shadow lembut + blur). *Spotlight hover* untuk card interaktif.
- **Motion (skill `animate`):** refine page-transition framer-motion yang ada; micro-interaction — press button, lift card, indikator nav aktif geser, shimmer skeleton, count-up KPI, slide toast. Spring/ease-out-quint, transform GPU-friendly, reduced-motion dihormati.
- **Imagery (higgsfield):** set aset abstrak institusional — hero landing, panel auth, tekstur ambient, ilustrasi empty-state. Gradient mesh navy/biru, pita data, cahaya arsitektural. Disimpan ke `public/` (mis. `public/img/`).
- **Referensi (21st.dev/magic):** inspirasi komponen (hero, feature grid, package card, trust strip, stat card) → **adaptasi ke token kita**, bukan paste mentah.

---

## 3. Cakupan & eksekusi (cascade + polish klien)

**Tier 0 — Fondasi (otomatis menyentuh ±85 halaman):**
`tailwind.config.ts`, `styles/globals.css`, primitives (`components/ui/*`: card/button/badge/input/label/textarea/stat/dialog/confirm-dialog/banner/skeleton), layout (`AuthSplitLayout`, `DashboardLayout`, `Sidebar`, `Header`, `Logo`, `NotificationBell`).

**Tier 1 — Bespoke klien:**
- Landing `/` (index.tsx)
- Auth: `login`, `register`, `forgot-password`, `reset-password/[token]`, `activate/[token]`
- Onboarding: `questionnaire`, `onboarding`, `kyc-status`
- Dashboard user: `index`, `products` + `[id]`, `purchases` + `[id]` + `[id]/pay`, `subscriptions`, `packages/[id]` + `content/[contentId]`, `invoices` + `[id]`, `affiliate`, `brokers`, `notifications`, `profile`, **`market` (baru)**

**Tier 2 — Admin (ringan):** ikut cascade fondasi otomatis + pass ringan stat/card/tabel di admin high-traffic (overview, users, purchases, reports). Bukan rombak bespoke per halaman.

---

## 4. Menu baru "Market" (TradingView) — CLIENT ONLY

- **Halaman:** `pages/dashboard/market.tsx` di dalam `DashboardLayout` (otomatis active-only via guard dashboard yang ada). Akses: **semua klien aktif** (status `active`, KYC approved). **Admin tidak punya menu ini.**
- **Sidebar:** entri nav client-only baru "Market" (Sidebar role-aware — tambah di section klien, JANGAN di admin). Icon chart (mis. `LineChart`/`CandlestickChart` lucide).
- **Komposisi (Market Hub lengkap):**
  - Ticker tape berjalan (atas)
  - Advanced Real-Time Chart (utama, simbol bisa diganti)
  - Watchlist / Market Overview (samping)
  - Economic Calendar (bawah)
- **Embed:** TradingView free embeddable widgets (tanpa API key). Komponen reusable `components/market/TradingViewWidget.tsx` yang inject script eksternal via `useEffect` + cleanup saat unmount + `key` per config; SSR-safe (render client-side, skeleton saat boot).
- **Default watchlist (relevan CFD/futures advisory, adjustable):** EURUSD, GBPUSD, USDJPY, XAUUSD (emas), US oil (WTI), indeks (mis. SPX500/US30), BTCUSD.
- **Tema widget:** light, selaras "Refined Navy elevated" (aksen navy/biru). Bisa direvisi.
- **Catatan:** murni additive — tidak mengubah flow/route lain.

---

## 5. Pagar pengaman (WAJIB dijaga semua agent)

- Tanpa ubah route, field form, copy, atau logika bisnis. Props/contract komponen tetap (visual-only) kecuali fitur Market yang additive.
- **Skeleton-saat-loading dipertahankan** di setiap komponen yang fetch (pulse, tint navy).
- **Konvensi bundle:** client import enum dari `@/lib/db/types`, BUKAN `@/lib/db/models` (mencegah mongoose masuk bundle client).
- Responsif (MediaQuery/grid) + reduced-motion tetap dihormati.
- Tanpa comment teknis di kode; UI tanpa teks yang berbau AI/WIP (data sample boleh).
- Jaga `lib/db/client.ts` `dns.setServers` (jangan dihapus).
- Verifikasi: `npm run build` (+ typecheck) hijau; jalankan app + cek visual halaman kunci.

---

## 6. Orkestrasi (ultracode Workflow)

1. **Fase Aset (paralel):** generate aset higgsfield (hero, auth panel, tekstur, empty-state) → simpan ke `public/img/`.
2. **Fase Fondasi (1 pass, blocking):** kunci tailwind config + globals + primitives + layout. Semua agent Tier 1/2 berikutnya HARUS pakai token/primitive hasil fase ini.
3. **Fase Klien (pipeline paralel per grup):** landing · auth · onboarding · dashboard-core · dashboard-commerce (products/purchases/subscriptions/invoices) · packages-content · affiliate/brokers/notifications/profile · **Market**.
4. **Track terpisah paralel:** adapter OpenWA (Bagian 1).
5. **Fase Admin (ringan):** cascade check + polish high-traffic.
6. **Fase Verifikasi:** `npm run build` + cek visual + perbaiki regresi.

---

## 7. Definition of done

- Build hijau (typecheck + next build).
- Semua halaman klien tampil dengan bahasa desain baru; admin segar via cascade.
- Menu Market berfungsi (widget TradingView render, client-only, active-only).
- Provider WA OpenWA bisa dipilih via `WA_PROVIDER=openwa`; default fonnte tetap aman.
- Tidak ada perubahan flow/UX; tidak ada route/field/logika yang berubah.
