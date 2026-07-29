# Stack & Architecture — govista

## Stack (locked)

| Layer | Choice |
|---|---|
| Framework | **Next.js (Pages Router)** + TypeScript |
| Styling | Tailwind CSS |
| UI primitives | shadcn/ui |
| State (client) | zustand |
| Auth | NextAuth (Credentials provider; Google reserved for later) |
| API | Next.js API routes (`pages/api/*`) — fullstack, no separate backend |
| Database | MongoDB (shared cluster with retupay; logical DB `govista`) |
| ODM | Mongoose (locked — see ADR-010) |
| Email | Nodemailer over Gmail SMTP |
| WhatsApp | Fonnte HTTP API |
| Payment | Flip (simulator Phase 1, real Phase 2+) |
| E-Signature | Privy (simulator Phase 1, real Phase 2+) |
| File storage | Local filesystem under `storage/` in repo (gitignored) |
| Validation | zod |
| Form | react-hook-form + zod resolver |
| Date | dayjs |

**Excluded (do not add):** App Router (use Pages Router), Firebase, S3, Redis, separate backend service.

## Folder layout (Pages Router convention)

```
govista/
├── pages/
│   ├── _app.tsx
│   ├── _document.tsx
│   ├── index.tsx                       # public landing (or redirect to /login)
│   ├── login.tsx
│   ├── register.tsx
│   ├── activate/[token].tsx            # email activation landing
│   ├── questionnaire.tsx               # gated by status: pending_questionnaire
│   ├── onboarding.tsx                  # gated by status: pending_onboarding
│   ├── dashboard/
│   │   ├── index.tsx                   # user home
│   │   ├── products/
│   │   │   ├── index.tsx               # catalog
│   │   │   └── [id].tsx                # detail + buy CTA
│   │   ├── subscriptions.tsx           # my subscriptions
│   │   ├── purchases.tsx               # my purchase history
│   │   └── profile.tsx
│   ├── admin/
│   │   ├── index.tsx                   # admin overview/reports
│   │   ├── users/                      # user mgmt
│   │   ├── kyc/                        # review queue
│   │   ├── products/                   # CRUD
│   │   ├── questionnaire/              # CRUD questions + scoring config
│   │   ├── reports/
│   │   └── config.tsx                  # system config
│   └── api/
│       ├── auth/[...nextauth].ts
│       ├── register/index.ts           # POST register
│       ├── register/activate.ts        # POST activate by token
│       ├── questionnaire/
│       │   ├── index.ts                # GET active questions for user
│       │   └── submit.ts               # POST submit answers
│       ├── kyc/
│       │   ├── upload.ts               # POST multipart KYC files
│       │   └── status.ts               # GET own status
│       ├── products/
│       │   ├── index.ts
│       │   └── [id].ts
│       ├── purchases/
│       │   ├── create.ts               # initiate Flip bill
│       │   └── webhook.ts              # Flip callback (sim or real)
│       ├── admin/
│       │   ├── kyc/[userId]/review.ts  # approve/reject
│       │   ├── users/...
│       │   ├── products/...
│       │   ├── questionnaire/...
│       │   └── reports/...
│       └── webhooks/
│           ├── flip.ts                 # alias of purchases/webhook
│           └── privy.ts                # signing callback (Phase 2)
├── lib/
│   ├── db/
│   │   ├── client.ts                   # MongoClient singleton
│   │   └── collections.ts              # collection accessors
│   ├── auth/
│   │   ├── options.ts                  # NextAuth config
│   │   └── guards.ts                   # withAuth, withRole, withStatus helpers
│   ├── email/
│   │   ├── transporter.ts              # nodemailer Gmail
│   │   └── templates/                  # activation, kyc-result, purchase-success, ...
│   ├── whatsapp/
│   │   └── fonnte.ts                   # send() wrapper
│   ├── privy/
│   │   ├── client.ts                   # real client (Phase 2)
│   │   ├── simulator.ts
│   │   └── index.ts                    # switcher: real vs simulator
│   ├── flip/
│   │   ├── client.ts                   # real client (Phase 2)
│   │   ├── simulator.ts
│   │   └── index.ts                    # switcher
│   ├── storage/
│   │   └── local.ts                    # save/read files in storage/ dir
│   ├── status/
│   │   └── machine.ts                  # user status transitions
│   ├── token/
│   │   └── activation.ts               # generate + verify activation token
│   └── env.ts                          # zod-validated env loader
├── components/
│   ├── ui/                             # shadcn output
│   ├── auth/
│   ├── kyc/
│   ├── product/
│   └── admin/
├── stores/                             # zustand stores per feature
│   ├── useAuthStore.ts
│   ├── useKycStore.ts
│   └── ...
├── types/
│   ├── user.ts
│   ├── product.ts
│   └── ...
├── storage/                            # gitignored — KYC files, user uploads
│   └── .gitkeep
├── docs/
│   ├── context/
│   └── requirements/
├── public/                             # static assets (logos, etc.)
├── .env.local.example
├── next.config.js
├── tailwind.config.ts
├── tsconfig.json
└── package.json
```

## Class-style preference

Wisnu prefers **class-based code** over standalone functions across his projects (auto-memory rule). Apply to:

- DB repository / accessor objects (e.g. `class UserRepo`)
- Service layers (e.g. `class RegistrationService`, `class KycReviewService`)
- Integration adapters (e.g. `class PrivySimulator implements PrivyClient`)
- Status machine (`class UserStatusMachine`)

Component bodies in React stay as function components (idiomatic), but business logic they call should live in classes.

## Configuration / env

All config flows through `lib/env.ts` (zod-validated). Required keys (Phase 1):

```
MONGODB_URI=
MONGODB_DB=govista

NEXTAUTH_URL=
NEXTAUTH_SECRET=

# Gmail SMTP (provided by user later)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=
SMTP_PASS=
SMTP_FROM=

# Fonnte (provided by user later)
FONNTE_API_KEY=
FONNTE_DEVICE=

# Integration switchers
PRIVY_MODE=simulator   # simulator | real
FLIP_MODE=simulator    # simulator | real

# Real Privy (Phase 2)
PRIVY_BASE_URL=
PRIVY_API_KEY=

# Real Flip (Phase 2)
FLIP_BASE_URL=
FLIP_SECRET_KEY=
FLIP_VALIDATION_TOKEN=

# Activation token
ACTIVATION_TOKEN_SECRET=
ACTIVATION_TOKEN_TTL_HOURS=24

# Storage
STORAGE_DIR=./storage
PUBLIC_FILE_BASE_URL=/api/files
```

Secrets are loaded from `.env.local`, never committed. `.env.local.example` checked in with empty values.

## Convention: API responses

All API routes return:

```ts
// success
{ ok: true, data: <T> }
// error
{ ok: false, error: { code: string, message: string, details?: any } }
```

HTTP status codes are still meaningful (2xx, 4xx, 5xx). Error codes are stable strings the FE can switch on.

## Convention: middleware-style guards

API routes use composable guards:

```ts
export default withAuth(withRole('user', withStatusAtLeast('active', handler)))
```

Implemented in `lib/auth/guards.ts`. Page-side guarding goes through `getServerSideProps` calling the same library.
