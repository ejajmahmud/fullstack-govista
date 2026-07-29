# Aktivasi WhatsApp via OpenWA (govista)

Sejak revamp 2026-06-21, provider notifikasi WhatsApp default govista = **OpenWA**
(gateway self-hosted Baileys di server yang sama, pm2 `openwa` :2785).

Provider lama (Fonnte, Twilio) tetap tersedia — tinggal ganti `WA_PROVIDER`.

## Arsitektur

- `lib/whatsapp/openwa.ts` — adapter. Kirim ke
  `POST {OPENWA_BASE_URL}/sessions/{OPENWA_SESSION}/messages/send-text`
  dengan header `X-API-Key: {OPENWA_API_KEY}`, body `{ chatId: "628xxxx@c.us", text }`.
- `lib/whatsapp/index.ts` — `WhatsApp.client()` memilih adapter dari `WA_PROVIDER`.
- Tidak silent-skip: kalau creds kosong/salah, adapter throw → tercatat di `notification_log`
  dengan prefix `[openwa]` (cek di `/admin/notifications`).

## Env yang perlu di-set (server `.env.local`)

```
WA_PROVIDER=openwa            # sudah jadi default, set eksplisit kalau mau jelas
OPENWA_BASE_URL=http://127.0.0.1:2785/api   # same-box (default). Alternatif: https://openwa.tanurtourv2.com/api
OPENWA_API_KEY=<API_MASTER_KEY OpenWA>      # JANGAN commit
OPENWA_SESSION=<id/nama session yang dipakai kirim>
```

> `OPENWA_BASE_URL` punya default localhost, jadi minimal cukup set `OPENWA_API_KEY` + `OPENWA_SESSION`.

## Cara dapat creds

1. **API key:** ambil `API_MASTER_KEY` dari `/app/tanur/openwa/.env` di server (chmod 600).
   Atau buat API key baru via dashboard OpenWA (Auth > API Keys) — role minimal OPERATOR untuk kirim.
2. **Session:** buka dashboard `https://openwa.tanurtourv2.com` → buat session (mis. nama `govista`)
   → scan QR dari WhatsApp HP pengirim → tunggu status **connected**.
   Nilai `OPENWA_SESSION` = id/nama session tersebut.

## Smoke test

1. Restart app: `pm2 restart govista-web`.
2. Login admin → `/admin/whatsapp-test`. Pastikan "Provider aktif: OpenWA (Self-hosted)" + badge **Configured**.
3. Kirim pesan tes ke nomormu. Cek HP. Kalau gagal, lihat `/admin/notifications` (error prefix `[openwa]`)
   dan pastikan session OpenWA masih connected.

## Revert (kalau perlu)

Set `WA_PROVIDER=fonnte` (atau `twilio`) di `.env.local` + `pm2 restart govista-web`.
Creds lama Fonnte/Twilio masih utuh.
