# User Status Machine — govista

The single most load-bearing concept in govista's auth flow. Every gate in the UI and API consults this.

## Status enum

| Status | Meaning | Can authenticate? | Where they get routed on access |
|---|---|---|---|
| `pending_questionnaire` | Just registered. Agreement accepted, password set. Has not filled risk-profile questionnaire. | Yes (limited session) | `/questionnaire` only — all other routes redirect here |
| `pending_activation` | Questionnaire submitted. Activation email sent. Has not clicked link yet. | No (login blocked with explicit message) | Login form shows: "Please activate via the email we sent" |
| `pending_onboarding` | Activated. First login pending. Has not completed KYC + profile fields. | Yes | `/onboarding` only — all dashboard routes redirect here |
| `pending_kyc_review` | Onboarding submitted. KYC docs uploaded. Awaiting admin review. | Yes | `/dashboard` (read-only mode — cannot purchase products) |
| `active` | KYC approved by admin. Full access. | Yes | Wherever they navigate. |
| `kyc_rejected` | Admin rejected KYC. Must re-upload. Reason shown. | Yes | `/onboarding` with rejection banner — re-upload allowed |
| `suspended` | Admin suspended account. | No (login blocked) | Login form shows: "Account suspended — contact support" |

## Allowed transitions

```
[NEW]
  └─→ pending_questionnaire   (POST /api/register success)

pending_questionnaire
  └─→ pending_activation      (POST /api/questionnaire/submit success)

pending_activation
  └─→ pending_onboarding      (GET /activate/[token] valid + unexpired)

pending_onboarding
  └─→ pending_kyc_review      (POST /api/kyc/upload completes profile + docs)

pending_kyc_review
  ├─→ active                  (admin approve)
  └─→ kyc_rejected            (admin reject + reason)

kyc_rejected
  └─→ pending_kyc_review      (user re-submits KYC)

active
  └─→ suspended               (admin suspend)

suspended
  └─→ active                  (admin reinstate)
```

Backwards transitions outside this graph are rejected by the machine.

## Gating logic

Implemented as `class UserStatusMachine` in `lib/status/machine.ts`. Two guards are exposed:

### `canAccess(route, status): boolean`

Used by `getServerSideProps` and API guards.

- `route = 'auth'` (NextAuth callback): allowed for `pending_questionnaire`, `pending_onboarding`, `pending_kyc_review`, `active`, `kyc_rejected`. Rejected for `pending_activation`, `suspended`.
- `route = 'questionnaire'`: only `pending_questionnaire`.
- `route = 'onboarding'`: `pending_onboarding`, `kyc_rejected`.
- `route = 'dashboard.read'`: `pending_kyc_review`, `active`, `kyc_rejected` (banner only).
- `route = 'dashboard.purchase'`: only `active`.
- `route = 'admin.*'`: only role=admin and status=active.

### `nextRoute(status): string`

The destination after login. The auth callback redirects there.

```
pending_questionnaire  → /questionnaire
pending_onboarding     → /onboarding
pending_kyc_review     → /dashboard           (banner: "KYC under review")
active                 → /dashboard
kyc_rejected           → /onboarding          (banner: "KYC rejected: <reason>")
pending_activation     → 401 (do not let through to NextAuth.session)
suspended              → 401
```

## Why `pending_activation` blocks login

Spec says: *"Setelah mengisikan password, jangan buat user bisa login. Set status user sudah terdaftar namun ketika login dia harus isi quisioner itu. Setelah isi quisioner baru dapat email aktifasi agar dia bisa login ke dashboard."*

So:
- Right after registration, user CAN log in BUT only to fill the questionnaire (`pending_questionnaire`).
- After submitting questionnaire, login is blocked (`pending_activation`) until the activation link is clicked.
- This is the only state where credential-correct authentication is rejected.

We implement this by having the NextAuth `authorize()` callback throw for `pending_activation` and `suspended`.

## Edge cases

- **Activation link expired** (`ACTIVATION_TOKEN_TTL_HOURS` exceeded): page shows "Resend activation" button → POST `/api/register/resend-activation` regenerates token + emails.
- **User logs in with `pending_questionnaire` and abandons**: session cookie keeps them in that state; next visit lands them back at `/questionnaire`.
- **Admin reject after approve**: not allowed by the graph. Use `suspended` instead.
- **Race: user submits onboarding twice**: idempotent on `pending_onboarding` → `pending_kyc_review`. From `pending_kyc_review` further uploads are rejected unless current state is `kyc_rejected`.
