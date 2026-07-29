---
title: "Govista — Implementation Summary"
subtitle: "PT Vistamaju Penasihat Berjangka — Client Portal"
author: "PT Vistamaju Penasihat Berjangka"
date: "8 Mei 2026"
geometry: margin=2.5cm
fontsize: 11pt
---

# Ringkasan Eksekutif

**Govista** adalah portal klien untuk PT Vistamaju Penasihat Berjangka — perusahaan advisory CFD/futures yang teregulasi Bappebti/OJK. Portal ini menyediakan flow lengkap dari registrasi user, KYC, pembelian paket layanan, sampai pembayaran performance fee, dengan dukungan administrator yang komprehensif.

## Status pengembangan

- **Phase 1 (Onboarding & Monetization):** SELESAI — 12 dari 12 milestone shipped
- **Phase 3 (Performance Fee & Invoicing):** SELESAI — Milestone 15 shipped
- **Phase 5 (Affiliate, IB):** SELESAI — Milestone 13 & 14 shipped
- **Cross-cutting polish:** SELESAI — notifikasi in-app, profil user, simulator UI, sweep cron, dll
- **Production deploy:** LIVE di server tanur@139.59.119.137 dengan PM2 + Nginx + Resend (mail)

## Skala kode

| Kategori | Jumlah |
|---|---|
| Mongoose models | 16 |
| Class-based services | 16 |
| API routes | ~70+ |
| User-facing pages | ~12 |
| Admin pages | ~25+ |
| Reusable components | ~18 |
| Adapter (Flip + Privy + Mail) | 3 |

---

# Stack Teknologi

| Layer | Teknologi |
|---|---|
| Frontend | Next.js 15 (Pages Router) + TypeScript strict |
| UI | Tailwind CSS + shadcn/ui (manual install) |
| State | Zustand (client) |
| Auth | NextAuth (Credentials provider, Phase 1) |
| Database | MongoDB (shared cluster, db `govista`) |
| ODM | Mongoose |
| Storage | Local filesystem (`/storage`) — tidak pakai S3 |
| Email | Resend di production, Gmail SMTP di local dev |
| WhatsApp | Fonnte (real, working) |
| PDF | pdf-lib (pure JS) |
| Excel parsing | xlsx package |
| Payment gateway | Flip simulator (Phase 1, real Phase 2) |
| E-signature & meterai | Privy simulator (Phase 1, real Phase 2) |
| Process manager | PM2 |
| Reverse proxy | Nginx |

---

# Arsitektur Aplikasi

## Status Machine User

User melewati state machine berikut:

```
pending_questionnaire
    ↓ (submit kuesioner)
pending_activation
    ↓ (klik link aktivasi email)
pending_onboarding
    ↓ (upload KTP + selfie)
pending_kyc_review
    ↓ (admin review)
        ├── active           ← (langganan + akses penuh)
        └── kyc_rejected     ← (re-upload dokumen)

Cabang: active ↔ suspended (admin action)
```

Login diblokir hanya pada status `pending_activation` dan `suspended`.

## Routing

- User dengan status `active` → `/dashboard`
- User dengan status `pending_kyc_review` → `/kyc-status` (timeline progres)
- Admin → `/admin`
- Setiap status memiliki halaman tersendiri yang sesuai

---

# Modul yang Sudah Selesai

## Phase 1 Milestone

### M1–M4: Foundation & Auth
- Project bootstrap dengan Next.js 15 + TypeScript strict
- MongoDB connection layer (class-based)
- NextAuth Credentials provider dengan status machine
- Public registration dengan acceptance perjanjian
- Risk profile questionnaire (16 pertanyaan, 4 kategori)
- Email aktivasi via Nodemailer + Gmail (local) / Resend (server)

### M5: KYC Onboarding
- 4-step wizard upload (Profil → KTP → Selfie → Review)
- Form profil lengkap (DOB, alamat, pekerjaan, NPWP, dst.)
- File upload via formidable
- Status transition `pending_onboarding → pending_kyc_review`
- Halaman `/kyc-status` dengan timeline progres untuk user yang menunggu review

### M6: Admin KYC Review
- Queue list dengan filter status, pencarian, sort by date
- Detail user dengan profil lengkap + dokumen viewer
- Per-document approve/reject dengan alasan
- Audit log untuk semua aksi admin
- Notifikasi email + WhatsApp ke user setelah approve/reject

### M7: Admin User Management
- List user dengan 6 tab filter (status)
- Detail user dengan 6 tab: Profil, KYC, Langganan, Pembelian, Aktivitas, Notifikasi
- Aksi admin: Suspend, Reinstate, Reset Password (auto-generate, kirim via email + WA), Resend Activation
- Tracking `lastLoginAt` di NextAuth callback

### M8: Product Catalog (Service Packages)
- Admin CRUD: list dengan filter, create/edit form, image upload, soft archive
- Field per produk: nama, tipe (education/signal/ea/combo), harga IDR, durasi hari, fitur, performance fee %, affiliate commission %
- User catalog grid dengan filter tipe + halaman detail produk dengan CTA "Beli paket"

### M9: Purchase Flow + Flip Simulator
- 3 model baru: `purchase`, `subscription`, `sim_flip_bill`
- Flip adapter (interface + simulator + Real placeholder)
- HMAC-SHA256 webhook signature verification
- Idempotent webhook handling (terminal-state guard)
- Hosted simulator page `/sim/flip/[billId]` dengan tombol simulate paid/failed/expired
- Auto-create subscription saat purchase paid
- Email + WhatsApp notification "purchase paid"
- User pages: `/dashboard/purchases`, `/dashboard/subscriptions` dengan hitungan hari tersisa

### M10: Reports
- Money report (transactions per purchase)
- Users report (filter status + risk category)
- Financial P&L report (lihat bagian khusus di bawah)
- CSV export untuk semua report

### M11: Questionnaire Admin CRUD
- List pertanyaan dengan reorder via tombol arah atas/bawah
- Form create/edit dengan option editor untuk choice types
- Auto-slugify option value dari label
- Halaman `/admin/questionnaire/scoring` untuk threshold risk score

### M12: Agreements Admin CRUD
- Versioning UI (v1.0, v1.1, v2.0, dst.)
- Hanya satu versi yang aktif sekaligus
- Active version read-only (immutability untuk yang sudah disetujui user)
- Accepted-count surface (berapa user accept versi ini)

## Cross-cutting Polish

### Notifikasi In-App
- 16 tipe notif: KYC, account, password, purchase, subscription, invoice, affiliate
- 4 tone: info / success / warning / error
- Bell icon di header dengan badge unread count + polling 60 detik
- Dropdown 10 latest dengan mark-read
- Halaman penuh `/dashboard/notifications` dengan filter all/unread

### Profil User
- Edit field yang bisa diubah (kontak + alamat + pekerjaan + NPWP)
- Field KYC-verified read-only (nama, email, DOB, profil risiko)
- Change password dengan verifikasi password lama (bcrypt)

### Admin Config
- UI generic untuk SystemConfig CRUD
- JSON-aware editor untuk object values
- Tombol "Run Sweep" untuk maintenance (expire purchase + subscription)

### Simulator Observability
- Halaman `/admin/simulators` dengan tab Flip bills + Privy docs
- Tombol "Send test agreement" untuk demo Privy signing flow
- Force trigger paid/failed/expired untuk Flip
- Force-sign-all untuk Privy

### Privy E-Signature Simulator (Lengkap)
- AgreementPdfRenderer (pdf-lib): render A4 dari title + body markdown-ish + signature block
- `applyEMeterai`: overlay simulasi e-meterai stamp + watermark "DITANDATANGANI DIGITAL"
- Hosted page `/sim/privy/[docId]` dengan PDF preview + token-gated sign button
- Webhook scaffold dengan HMAC verify
- Admin trigger di `/admin/simulators` untuk demo

---

# Modul Phase 3 & Phase 5

## M13: Affiliate (Phase 5)

**Konsep:** User yang sudah daftar otomatis dapat referral code 8-karakter. Mereka bisa share link `?ref=KODE`. Saat referee daftar dan beli paket, referrer otomatis dapat komisi.

**Flow:**
1. User register → auto-generate `referralCode`
2. Bagikan link `register?ref=KODE`
3. New user daftar via link → `referredBy` ter-link
4. New user beli paket → komisi auto-dibuat (status `pending`)
5. Admin approve komisi
6. Admin mark-paid manual ATAU trigger payout otomatis via Flip Disbursement (toggleable)

**Struktur:**
- Per-package commission% override (`affiliateCommissionPct`)
- Default commission% via SystemConfig `affiliate.default_commission_pct`
- Mode payout: `affiliate.payout_mode` = `manual` atau `auto_flip`
- Flip Disbursement adapter (sim + Real placeholder)

**Halaman:**
- `/dashboard/affiliate` (user) — referral code + link, stats (referred count, commission breakdown), riwayat
- `/admin/affiliates` — list affiliate dengan total earned + pending value
- `/admin/affiliates/commissions` — antrian komisi dengan aksi approve/mark-paid/payout/cancel

## M14: Broker / IB Link (Phase 5)

**Konsep:** Mendukung 3 broker partner Indonesia. Saat user sudah punya minimum 1 paket berlangganan paid, mereka bisa akses daftar broker dan klik IB link untuk daftar broker. Click di-track untuk attribution.

**Struktur:**
- Model `broker` (nama, kode slug, deskripsi, logo, website)
- Model `broker_link` (multiple per broker, optional per-package, ibCode + redirectUrl)
- Model `ib_click_log` dengan privacy-preserving ipHash (sha256 + secret)

**Visibility gate:** User butuh minimum 1 `purchase.status='paid'` untuk akses `/dashboard/brokers`.

**Flow click:**
1. User klik link → `/api/brokers/click?linkId=...`
2. System log click (userId, ipHash, userAgent, referer)
3. Redirect 302 ke broker URL dengan IB code

**Halaman:**
- `/admin/brokers` — list dengan thumbnail logo
- `/admin/brokers/new` — form broker baru
- `/admin/brokers/[id]` — edit broker + manage IB links + upload logo
- `/dashboard/brokers` — user-side dengan gate; card per broker dengan tombol per-link

## M15: Invoice & Performance Fee (Phase 3)

**Konsep:** Untuk produk EA (Expert Advisor / Auto Trade), perusahaan menagih performance fee setelah period selesai berdasarkan profit user di akun trading mereka. Admin upload Excel report dari trader, sistem hitung fee per user, generate invoice, kirim via email + Flip VA bill, user bayar.

**Flow:**
1. Admin upload Excel (`account name`, `account number`, `balance`, `high watermark`)
2. Sistem parse + simpan `trading_report` dengan rows
3. Admin match accountNumber ke user (1-by-1)
4. Sistem `generate-invoices` → calc per row → buat invoice draft
5. Admin approve invoice
6. Admin send → render PDF + create Flip VA bill + kirim email + WA
7. User klik link bayar → Flip simulator → webhook → invoice flips ke `paid`

**Performance fee calc:**
- Profit = max(0, balance − high_watermark)
- Base fee = 30% × profit (configurable)
- Addendum fee = 50% × max(0, profit − HWM) — hanya jika profit > 100% dari HWM
- Gross fee = base + addendum

**Tax (configurable via SystemConfig):**
- PPN 11% (added)
- PPh 2% final (deducted)
- Total = subtotal + PPN − PPh

**InvoicePdfRenderer:**
- A4 dengan branding govista, bill-to, periode
- Line items table
- Total breakdown dengan PPN/PPh detail
- Footer notes

**Halaman:**
- `/admin/trading-reports` — list + upload form
- `/admin/trading-reports/[id]` — review parsed rows + match user + generate invoices
- `/admin/invoices` — list dengan tabs filter status
- `/admin/invoices/[id]` — detail dengan aksi approve/send/cancel + view PDF
- `/dashboard/invoices` — user list dengan tombol "Bayar" untuk yang `sent`
- `/dashboard/invoices/[id]` — detail dengan rincian + tombol bayar besar

## Laporan Keuangan (Financial P&L)

**Konsep:** Konsolidasi semua aliran uang yang melibatkan perusahaan dalam satu rentang tanggal — bukan hanya transaksi pembelian, tapi juga pendapatan service fee dan kewajiban ke afiliasi.

**Komponen:**
1. **Pendapatan**:
   - Pembelian paket (purchases yang lunas) — gross
   - Performance fee invoice (subtotal pre-tax)
   - Per-tipe breakdown
2. **Posisi Pajak**:
   - PPN dipungut (utang ke negara)
   - PPh dipotong (kredit pajak user)
3. **Pengeluaran**:
   - Komisi afiliasi yang dibayar
4. **Net Revenue**: Total revenue − komisi
5. **Pending Exposure**: pembelian belum dibayar, invoice menunggu, komisi pending

**Output:** Halaman `/admin/reports/financial` dengan KPI cards (Net Revenue highlighted), revenue breakdown, posisi pajak panel, pengeluaran panel, pending panel. Plus CSV export.

---

# Production Deployment

**Server:**
- Host: `tanur@139.59.119.137`
- OS: Ubuntu 24.04 LTS
- Node: 20.20.2, npm: 10.8.2
- PM2: 6.0.14 (running side-by-side dengan retupay services)
- Nginx: 1.24.0

**Konfigurasi:**
- App location: `/home/tanur/govista/`
- PM2 process: `govista-web`
- Internal port: **3020**
- Nginx config: `/etc/nginx/sites-available/govista.tanurtourv2.com`
- Domain target: `govista.tanurtourv2.com` (perlu A-record ke 139.59.119.137)
- Logs: `/home/tanur/govista/logs/` + `/var/log/nginx/govista_*.log`

**Persistence:**
- `pm2-tanur.service` (systemd) enabled — auto-restart on boot
- `pm2 save` udah dijalanin — process list ter-persist di `~/.pm2/dump.pm2`

**Mail provider:**
- Production server: **Resend** (Gmail SMTP outbound 465/587 di-block oleh VPS provider)
- Local dev: tetap Gmail SMTP
- Switching via `MAIL_PROVIDER` env (`smtp` atau `resend`)
- Domain `pk-ent.com` perlu di-verify di Resend dashboard untuk delivery production

**Pending tasks (post-deploy):**
1. **DNS update**: A-record `govista.tanurtourv2.com` → `139.59.119.137`
2. **SSL/HTTPS**: `sudo certbot --nginx -d govista.tanurtourv2.com` setelah DNS resolve
3. **NEXTAUTH_URL → https://**: setelah SSL aktif
4. **Verify Resend sender domain**: tambahkan `pk-ent.com` di Resend dashboard

---

# Database Models (Lengkap)

| Model | Collection | Kegunaan |
|---|---|---|
| User | `user` | Auth + profil + status |
| Agreement | `agreement` | Versioned T&C |
| QuestionnaireQuestion | `questionnaire_question` | Pertanyaan profil risiko |
| QuestionnaireResponse | `questionnaire_response` | Jawaban user |
| ActivationToken | `activation_token` | Token email aktivasi |
| KycDocument | `kyc_document` | KTP + selfie + status |
| AuditLog | `audit_log` | Aksi admin terhadap user |
| ServicePackage | `service_package` | Katalog produk |
| Purchase | `purchase` | Pembelian paket |
| Subscription | `subscription` | Akses aktif setelah paid |
| SimFlipBill | `sim_flip_bill` | Bill Flip simulator |
| SimPrivyDoc | `sim_privy_doc` | Doc Privy simulator |
| SystemConfig | `system_config` | Key-value admin-tunable |
| NotificationLog | `notification_log` | Log outbound email/WA |
| UserNotification | `user_notification` | In-app notification |
| AffiliateCommission | `affiliate_commission` | Komisi affiliate |
| SimFlipDisbursement | `sim_flip_disbursement` | Disbursement Flip sim |
| Broker | `broker` | Broker partner |
| BrokerLink | `broker_link` | IB link |
| IbClickLog | `ib_click_log` | Click tracking |
| TradingReport | `trading_report` | Excel upload + parsed rows |
| Invoice | `invoice` | Tagihan performance fee |

---

# Catatan Operasional

## Backup
- Database: shared MongoDB cluster — backup mengikuti policy cluster
- Storage local (`storage/kyc/`, `storage/products/`, `storage/invoices/`, `storage/sim/`): perlu backup berkala (rsync ke external storage)

## Monitoring
- Health endpoint: `GET /api/health` — return `{mongo, smtp, env, flipMode, privyMode}`
- PM2 logs: `pm2 logs govista-web`
- Nginx access log: `/var/log/nginx/govista_access.log`
- Nginx error log: `/var/log/nginx/govista_error.log`

## Cron / Scheduled Tasks
- `POST /api/cron/sweep` (CRON_SECRET-protected) — flip pending purchase ke expired + active subscription past endDate ke expired
- Disarankan dijadwal setiap 1 jam via cron: `0 * * * * curl -H "x-cron-secret: $SECRET" http://localhost:3020/api/cron/sweep`

## Roll-out Checklist Saat Update
1. Build di local: `npm run build` (verify no errors)
2. Run lint + typecheck: `npm run lint && npm run type-check`
3. Test smoke flow di local
4. Rsync source ke server (exclude `node_modules`, `.next`, `storage`, `.env.local`)
5. Server: `npm ci` → `npm run build` → `pm2 restart govista-web`
6. Verify `curl /api/health`
7. Watch PM2 logs untuk error post-restart

---

# Sisa Pekerjaan (Phase 2)

Yang **belum** dibangun (di-deferred ke Phase 2):

- Real Flip integration (saat ini: simulator)
- Real Privy integration (saat ini: simulator)
- Domain consumer untuk Privy e-sig (tie ke flow registrasi → set `user.agreementSignedAt`)
- Google login provider
- Reset password user-side via email link (saat ini: hanya admin-side)
- Signal trading distribution (broadcast signals ke subscriber)
- Live-trade calendar (jadwal sesi live trading)
- Voucher / promo code di checkout
- Broker API integration untuk IB cross-check (saat ini: click-only tracking)
- Push notification (FCM / OneSignal)
- Mobile app (iOS + Android) — same backend

---

*Document generated 8 Mei 2026 · PT Vistamaju Penasihat Berjangka*
