# Flow — Registration & Onboarding

End-to-end happy path from a brand-new visitor to a fully-active user. Each step lists screen, API call, status mutation, and side effects.

## Overview

```
[Public]                    [pending_questionnaire]      [pending_activation]
  │                              │                            │
  └─ /register ──────────────────┤                            │
     POST /api/register          │                            │
     status=pending_questionnaire│                            │
                                 │                            │
                                 ├─ /login ───────────────────┤
                                 │  (auto-redirect to questionnaire)
                                 │                            │
                                 ├─ /questionnaire            │
                                 │  POST /api/questionnaire/submit
                                 │  status=pending_activation │
                                 │  → email sent              │
                                 │                            │
                                 │       (user closes browser)│
                                 │                            │
                                 │                            ├─ /activate/[token]
                                 │                            │  GET /api/register/activate
                                 │                            │  status=pending_onboarding
                                 │                            │
[pending_onboarding]                              [pending_kyc_review]   [active]
  │                                                    │                  │
  ├─ /login (allowed) ───────────────────────────────┤                    │
  │                                                    │                  │
  ├─ /onboarding                                       │                  │
  │  POST /api/kyc/upload                              │                  │
  │  status=pending_kyc_review                         │                  │
  │                                                    ├─ /dashboard      │
  │                                                    │  (read-only)     │
  │                                                    │                  │
  │                                  admin approves ───┴──────────────────┤
  │                                  status=active                        │
```

## Step 1 — Register

**Screen:** `/register`

Form fields:
- Full name
- Email (unique check on blur)
- Phone (E.164 normalized)
- Password (min 8 chars, must include letter + digit; UI strength meter)
- Password confirmation
- Agreement checkbox: *"Saya telah membaca dan menyetujui [Perjanjian Layanan](/agreement/v1)"*. The link opens current active agreement (`agreement` collection where `isActive: true`).

Submit handler:

**API:** `POST /api/register`

```ts
// body: { email, password, fullName, phone, agreementVersion }
// effects:
// 1. validate uniqueness of email
// 2. fetch active agreement, assert agreementVersion matches
// 3. hash password (bcrypt cost 12)
// 4. insert user with status='pending_questionnaire', agreementAcceptedAt=now
// 5. return { ok: true, data: { redirect: '/login?registered=1' } }
```

UI redirects to `/login` with a banner: *"Pendaftaran berhasil. Silakan login untuk melanjutkan kuesioner."*

## Step 2 — Login (limited)

**Screen:** `/login`

NextAuth Credentials provider authenticates email + password. The `authorize()` callback:

- If status is `pending_activation` → throw with message *"Akun belum aktif. Cek email aktivasi."*
- If status is `suspended` → throw with message *"Akun ditangguhkan. Hubungi support."*
- Otherwise return user object including `status`. Session JWT carries `{ userId, role, status }`.

After successful login, the post-auth redirect uses `UserStatusMachine.nextRoute(status)`:
- `pending_questionnaire` → `/questionnaire`

## Step 3 — Questionnaire

**Screen:** `/questionnaire`

Guards (server-side `getServerSideProps`):
- Require session.
- Require `status === 'pending_questionnaire'`. Otherwise redirect via `nextRoute()`.

UI: render active questions (sorted by `order`) from `questionnaire_question` where `isActive: true`. Group by category. Single-page form (or wizard if > 12 questions; admin-tunable).

**API:** `GET /api/questionnaire` returns active questions (without scoring weights).

**API:** `POST /api/questionnaire/submit`

```ts
// body: { answers: [{ questionId, value }] }
// effects:
// 1. validate every required question is answered
// 2. snapshot question text into questionnaire_response
// 3. compute score = sum(option.score) for each chosen option
// 4. classify category using system_config 'risk_score.thresholds'
// 5. insert questionnaire_response
// 6. user.status = pending_activation
//    user.questionnaireSubmittedAt = now
//    user.riskScore, user.riskCategory set
// 7. generate activation token: random 32 bytes hex; store sha256(token); expiresAt = now + ACTIVATION_TOKEN_TTL_HOURS
// 8. send activation email (link: /activate/<rawToken>)
// 9. (optional) send WA notification via Fonnte
// 10. terminate the session — call NextAuth signOut on client after response
```

UI shows: *"Cek email Anda untuk link aktivasi. Link berlaku 24 jam."* + button "Resend".

## Step 4 — Activate

**Screen:** `/activate/[token]`

`getServerSideProps` calls internal API `POST /api/register/activate` with the token.

**API:** `POST /api/register/activate`

```ts
// body: { token }
// effects:
// 1. lookup activation_token by sha256(token)
// 2. assert not consumed and not expired
// 3. consume (set consumedAt = now)
// 4. user.status = pending_onboarding
// 5. (optional) auto-sign-in by setting NextAuth session cookie
// 6. return { ok: true, data: { redirect: '/login?activated=1' } }  // or auto into /onboarding
```

If invalid/expired: render error with "Resend activation" CTA → `POST /api/register/resend-activation` (idempotent, refreshes token).

## Step 5 — Login (real)

Same NextAuth flow, but now status is `pending_onboarding` → redirect `/onboarding`.

## Step 6 — Onboarding (KYC + profile completion)

**Screen:** `/onboarding`

Multi-step form:

1. **Profile completion** — fields beyond what registration collected:
   - Date of birth
   - Address (line 1, line 2, city, province, postal code)
   - Occupation, employer name (optional)
   - Income range (select)
   - NPWP (optional)
2. **KTP upload** — file picker (jpg/png/pdf, max 5 MB)
3. **Selfie upload** — file picker (jpg/png, max 5 MB). Tip: hold KTP next to face.
4. **Review & submit**

**API:** `POST /api/kyc/upload` (multipart/form-data; one or both files allowed per call, plus profile JSON in `body` field)

```ts
// effects:
// 1. validate file types/sizes
// 2. write files to STORAGE_DIR/kyc/<userId>/<docType>-<uuid>.<ext>
//    (gitignored)
// 3. insert kyc_document rows with status='pending_review'
// 4. mark prior pending_review docs of same type for this user as 'superseded'
// 5. update user profile fields
// 6. user.status = pending_kyc_review
//    user.kycSubmittedAt = now
// 7. (optional) WA notif via Fonnte: "Dokumen KYC diterima, akan direview admin"
// 8. (optional) audit_log entry
```

After submit: redirect to `/dashboard` with banner: *"Dokumen KYC sedang direview. Anda dapat menjelajah katalog tetapi belum bisa membeli sebelum disetujui."*

## Step 7 — Admin review

See `flow-kyc-admin-review.md`.

On approve → `user.status = active` → user can purchase.
On reject → `user.status = kyc_rejected`, `user.kycRejectionReason` set → next login lands on `/onboarding` with rejection banner + form pre-filled to retry.

## Email templates (Phase 1)

Stored under `lib/email/templates/`. All include both HTML and plain-text versions.

- `activation` — subject: "Aktivasi akun govista". Variables: `{ fullName, activationUrl, expiresInHours }`.
- `kyc_approved` — subject: "KYC Anda disetujui". Variables: `{ fullName, dashboardUrl }`.
- `kyc_rejected` — subject: "KYC perlu diperbaiki". Variables: `{ fullName, rejectionReason, retryUrl }`.
- `purchase_paid` — subject: "Pembayaran berhasil". Variables: `{ fullName, purchaseNo, packageName, amountFormatted, dashboardUrl }`.

## WhatsApp notifications (Phase 1, via Fonnte)

Optional but enabled when `FONNTE_API_KEY` is set. Same trigger points as email; shorter copy. `lib/whatsapp/fonnte.ts` handles the HTTP call; failures are logged to `notification_log` but never block the main flow.

## Failure modes & recovery

| Failure | Detection | Recovery |
|---|---|---|
| SMTP send fails | nodemailer throws | log to `notification_log` with status='failed'; surface to user "email mungkin tertunda; coba resend"; do not block status transition |
| Activation token lost / link not clicked in 24h | `expiresAt` past | `/activate/[token]` shows expired error; resend regenerates new token |
| Multiple KYC re-uploads | duplicate POST | new docs supersede old; idempotent via supersede logic |
| User abandons questionnaire | session cookie persists | next login lands them back at `/questionnaire`; no time limit |
| Admin reverses approval | not allowed by status machine | use `suspended` instead |
