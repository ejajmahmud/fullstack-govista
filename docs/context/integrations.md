# Integrations

What's wired up in Phase 1, what's stubbed, what's deferred. Each entry lists: purpose, mode (real / simulator / not yet), env vars, where the adapter lives.

## Email — Gmail SMTP via Nodemailer

- **Purpose:** activation emails, KYC result, purchase confirmation.
- **Mode:** real. Gmail account credentials provided by Wisnu separately.
- **Env vars:**
  ```
  SMTP_HOST=smtp.gmail.com
  SMTP_PORT=465
  SMTP_USER=<gmail address>
  SMTP_PASS=<app password from Google account>
  SMTP_FROM="govista <noreply@vistamaju.id>"   # display name + from address
  ```
- **Notes:**
  - Use **Gmail App Password**, not the account password. Requires 2FA enabled on the Google account, then create an App Password under Security → App Passwords. App Password is a 16-character string fed into `SMTP_PASS`.
  - For higher deliverability later, switch to a transactional provider (SendGrid, SES). The PRD notes SendGrid as a future option.
- **Adapter:** `lib/email/transporter.ts` (singleton nodemailer Transporter), `lib/email/Mailer` class wraps `sendTemplate(templateName, to, vars)`.
- **Templates:** `lib/email/templates/<name>.{html,txt}` — render with simple mustache replacement; no full template engine needed Phase 1.

## WhatsApp — Fonnte

- **Purpose:** activation reminder, KYC result, purchase confirmation.
- **Mode:** real. API key provided by Wisnu separately.
- **Env vars:**
  ```
  FONNTE_API_KEY=<from fonnte.com dashboard>
  FONNTE_DEVICE=<device id or phone number>
  ```
- **API:** Fonnte has a simple HTTP POST with `Authorization: <token>` header — see fonnte.com/docs.
- **Adapter:** `class FonnteClient` in `lib/whatsapp/fonnte.ts`. Method `send(toMsisdn, message)`. Logs every send to `notification_log` regardless of outcome. Failures are non-blocking — main flow proceeds.
- **MSISDN format:** Fonnte expects Indonesian numbers as `628xxx` (no plus). Normalize on the way in.

## Database — MongoDB

- **Cluster:** shared with retupay (same connection string).
- **Database name:** `govista`.
- **Env vars:**
  ```
  MONGODB_URI=<retupay cluster connection string>
  MONGODB_DB=govista
  ```
- **Driver / ODM:** TBD before first repo class — see `decisions.md`. Default to `mongodb` native + a thin repo class style; switch to mongoose only if schema validation needs are heavy.
- **Adapter:** `lib/db/client.ts` exposes `getDb()` returning `Db`. `lib/db/collections.ts` exposes typed collection getters: `users()`, `kycDocs()`, etc.

## Auth — NextAuth

- **Provider Phase 1:** Credentials only.
- **Provider reserved:** Google (schema has `referralCode` etc., but Google sign-in not wired Phase 1).
- **Env vars:**
  ```
  NEXTAUTH_URL=https://govista.local   # or production URL
  NEXTAUTH_SECRET=<openssl rand -hex 32>
  ```
- **Adapter:** `lib/auth/options.ts` exports `authOptions: NextAuthOptions`. Session strategy: JWT (no database adapter — keeps user collection clean and lets us own the schema). Token payload: `{ userId, role, status }`.
- **Guards:** `lib/auth/guards.ts` — `withAuth`, `withRole`, `withStatus` for API; `requireSession({ role?, statusAtLeast? })` for `getServerSideProps`.

## File storage — local

- **Purpose:** KYC docs (KTP, selfie). Future: product images.
- **Mode:** local filesystem only (no S3 in Phase 1).
- **Env vars:**
  ```
  STORAGE_DIR=./storage              # repo-relative; gitignored
  PUBLIC_FILE_BASE_URL=/api/files    # served by an API route, not Next static
  ```
- **Path layout:**
  ```
  storage/
    kyc/<userId>/<docType>-<uuid>.<ext>
    product/<productId>-<uuid>.<ext>
  ```
- **Adapter:** `class LocalStorage` in `lib/storage/local.ts`. Methods: `save(buffer, key)`, `read(key)`, `delete(key)`, `getStream(key)`.
- **Serving:** files NEVER served by Next static — `/api/files/[...path].ts` route enforces auth before streaming. KYC docs visible only to the owner and admins.

## Privy — E-Signature (simulator only Phase 1)

- **Purpose:** Phase 2 — sign perjanjian PDF + e-meterai per purchase.
- **Mode:** **simulator** in Phase 1. Adapter interface defined; real client stubbed.
- **Env vars (real, used in Phase 2):**
  ```
  PRIVY_MODE=simulator              # simulator | real
  PRIVY_BASE_URL=https://api.privy.id
  PRIVY_API_KEY=
  ```
- **Adapter shape (Phase 1):**
  ```ts
  interface PrivyClient {
    submitDocumentForSigning(input): Promise<{ docId: string, signingUrl: string }>;
    getStatus(docId): Promise<'draft'|'sent'|'signed'|'expired'>;
    downloadFinalPdf(docId): Promise<Buffer>;
  }
  class PrivySimulator implements PrivyClient { ... }
  class PrivyReal implements PrivyClient { ... }   // stub Phase 1
  // selector in lib/privy/index.ts based on PRIVY_MODE
  ```
- See `simulators-privy-flip.md` for simulator behavior.

## Flip — Payment (simulator only Phase 1)

- **Purpose:** create payment bill, receive webhook on payment events.
- **Mode:** **simulator** in Phase 1. Adapter interface + hosted-page mock implemented in our app.
- **Env vars:**
  ```
  FLIP_MODE=simulator                # simulator | real
  FLIP_SIM_SECRET=<openssl rand -hex 32>   # used to sign sim webhooks
  # Real (Phase 2)
  FLIP_BASE_URL=https://bigflip.id/api/v2
  FLIP_SECRET_KEY=
  FLIP_VALIDATION_TOKEN=
  ```
- **Adapter shape:**
  ```ts
  interface FlipClient {
    createBill(input): Promise<{ billId, paymentUrl, expiresAt }>;
    getBill(billId): Promise<Bill>;
    verifyWebhookSignature(headers, body): boolean;
  }
  ```
- See `simulators-privy-flip.md` for simulator behavior.

## Excluded / deferred

| Service | Reason |
|---|---|
| Firebase / FCM | Wisnu instructed: skip Phase 1. No mobile app, no push notif. |
| AWS S3 | Local file storage Phase 1. |
| Verihubs | Manual KYC review by admin Phase 1. |
| Zoom / Meet API | No live-trade calendar Phase 1. |
| Twilio | Fonnte is the chosen WA channel. |
| Midtrans / Xendit / DOKU | Flip chosen as PSP. |
| SendGrid | Gmail SMTP Phase 1; SendGrid considered for Phase 2 if deliverability becomes an issue. |
