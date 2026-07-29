# Architectural Decisions (ADR-style)

Each entry: context, decision, consequences. Append-only.

---

## ADR-001 — Pages Router (not App Router)

**Context.** Next.js offers two routers. Wisnu's instruction: "jangan pakai app router".

**Decision.** Use Pages Router for govista. All routes under `pages/`.

**Consequences.**
- `getServerSideProps` for page-level guards instead of route handlers + middleware files.
- Layouts handled via `_app.tsx` + per-page wrappers (no nested layouts via folder convention).
- Familiar mental model for the team. Mature ecosystem for shadcn + NextAuth on Pages Router.
- Migrating to App Router later is non-trivial (different routing semantics, RSCs); revisit only with explicit go-ahead.

---

## ADR-002 — Fullstack inside Next.js, no separate backend

**Context.** Wisnu: "ga perlu backend terpisah, langsung fullstack di next nya".

**Decision.** All HTTP endpoints live in `pages/api/*`. No separate Express/Nest service.

**Consequences.**
- Single deploy target. Lower op overhead Phase 1.
- Heavy/long jobs (PDF rendering, batch reports in Phase 3) may need to move to a worker later. Acceptable Phase 1.
- Per-route invocation model — no shared in-memory state across requests; rely on DB for state.

---

## ADR-003 — MongoDB shared cluster, separate logical DB

**Context.** Wisnu: same cluster as retupay, different DB name "govista".

**Decision.** `MONGODB_URI` shared with retupay. `MONGODB_DB=govista`.

**Consequences.**
- Network/latency similar to retupay.
- Cluster resource contention possible — monitor at scale.
- Backup / disaster-recovery scope must include both DBs.
- Connection pooling: each Next instance opens its own pool — keep `mongodb` driver options conservative (small `maxPoolSize`).

---

## ADR-004 — Local filesystem for uploads (no S3 Phase 1)

**Context.** Wisnu: "ga perlu pakai amazon s3, cukup gunakan dan simpan file di repo kita saja".

**Decision.** `STORAGE_DIR=./storage` under repo. Gitignored. KYC files served via auth-gated `/api/files/[...path]` route.

**Consequences.**
- Trivial setup. Works in dev and small-scale production (single host, persistent volume).
- Does NOT scale horizontally — multiple Next instances would diverge unless they mount shared storage. Acceptable Phase 1.
- Backup is the host's responsibility; document this in deploy runbook.
- Migration path: replace `LocalStorage` class with `S3Storage` when needed; keep the `Storage` interface stable.

---

## ADR-005 — Privy & Flip simulators in-process

**Context.** Wisnu: "untuk privy disiapkan dulu saja. Untuk flip, juga siapkan saja. Masing masing dari privy dan flip tolong buatkan simulator dulu."

**Decision.** Build `PrivySimulator` and `FlipSimulator` implementing the same `PrivyClient` / `FlipClient` interfaces as the (Phase 2) real adapters. Hosted simulator pages live under `pages/sim/*`. Switch via `PRIVY_MODE` / `FLIP_MODE` env vars.

**Consequences.**
- Phase 1 demos and dev work do not depend on external accounts.
- Real-mode swap is one env-var change + adapter implementation.
- Simulator URLs must NOT be reachable when mode is `real` — handler-level guard.
- Simulator state is persisted in MongoDB (audit-friendly) rather than memory.

---

## ADR-006 — User status machine in code, not config

**Context.** Status transitions are core business logic and should be reviewed/tested as code.

**Decision.** `class UserStatusMachine` in `lib/status/machine.ts`. Transitions and route mappings hard-coded. Adding a new status requires a code change + tests.

**Consequences.**
- Type-safe transitions. IDE/lint catches missing branches.
- Less flexibility — admins cannot edit transitions at runtime. This is a feature, not a bug.

---

## ADR-007 — Class-based service & repo style

**Context.** Wisnu prefers classes over standalone functions across his projects.

**Decision.** Repos, services, integration adapters, the status machine, and the email/wa/storage clients are classes. React components remain idiomatic function components.

**Consequences.**
- Coherent style across Wisnu's projects (retupay, retupay-merchant-portal, govista).
- Small overhead vs. plain functions. DI can be done by constructor injection if needed (Phase 1: simple singletons).

---

## ADR-008 — JWT session strategy in NextAuth (no database adapter)

**Context.** NextAuth supports DB-adapter sessions or JWT sessions.

**Decision.** Use JWT sessions. Token payload includes `{ userId, role, status }`. We OWN the `user` collection schema directly.

**Consequences.**
- No `accounts`, `sessions`, `verification_tokens` collections from the NextAuth schema cluttering our DB.
- Status changes don't auto-propagate to active sessions — when admin suspends a user, the JWT in their browser stays valid until expiry. We mitigate by re-checking `user.status` server-side on every guarded route (the JWT is just a hint, the DB is the source of truth).
- Token includes status — refresh on important transitions (call NextAuth's `update()` from client, or short token lifetime).

---

## ADR-009 — Activation token: hash-at-rest

**Context.** Activation tokens are bearer credentials; if DB leaks, attacker shouldn't get free activations.

**Decision.** Store `tokenHash = sha256(rawToken)`. Email contains the raw token. Lookup by hash. Tokens are 32 bytes random hex (256-bit). TTL 24h. Single-use (`consumedAt`). MongoDB TTL index auto-cleans expired rows.

**Consequences.**
- DB leak leaks hashes, not usable tokens.
- Deterministic lookup is still O(1) via unique index on `tokenHash`.

---

## ADR-010 — ODM: Mongoose

**Context.** Choice between Mongoose and `mongodb` native driver + custom repo classes.

**Decision.** **Mongoose.** Per Wisnu (2026-05-08).

**Consequences.**
- Mongoose schemas live under `lib/db/models/` (e.g. `User.ts`, `Purchase.ts`). Each defines a `Schema` + `Model`.
- Repo classes wrap Mongoose models — services depend on repos, not models directly. This keeps the Mongoose surface area encapsulated and lets us swap or version the schema without leaking through services.
- Schema validation runs at write time (Mongoose validators) plus at the API layer (zod). The two layers serve different needs: zod validates the request shape; Mongoose enforces invariants at the data boundary.
- Discriminators available if we need polymorphic collections later (e.g. notification log per channel).
- Connection management: `lib/db/client.ts` keeps a singleton `mongoose.connection`; `mongoose.set('strictQuery', true)`.

---

## ADR-013 — Branding: text-only wordmark, "ocean blue" palette

**Context.** Wisnu (2026-05-08): "Logo branding gunakan Text saja dulu. Untuk color gunakan ocean blue."

**Decision.**
- **Wordmark:** the literal string `govista` set in a strong sans-serif (Inter or Geist), lowercase, semi-bold to bold. No image asset Phase 1.
- **Color system:** primary palette is "ocean blue" — Tailwind's sky scale extended into deeper navy at 800–950 for accents. Defined in `tailwind.config.ts` as the `ocean` color family.
- **shadcn theme:** override the default `--primary` HSL CSS variables to point at the ocean palette (light + dark mode). Document exact values in `branding-and-design.md`.

**Consequences.**
- No image-asset pipeline / SVG export needed Phase 1.
- Easy to swap to image logo later — the `<Logo>` component encapsulates the wordmark and is the single place to change.
- Color choices propagate via Tailwind classes and shadcn CSS variables; do NOT hardcode hex values in components.

---

## ADR-011 — Email provider: Gmail SMTP Phase 1, transactional later

**Context.** PRD lists SendGrid; Wisnu provides Gmail credentials.

**Decision.** Phase 1: Gmail SMTP via Nodemailer. Watch deliverability. Move to SendGrid / Amazon SES if (a) volume exceeds Gmail free quota, (b) deliverability degrades, or (c) Phase 2 features (signal blasts, invoice emails) push volume.

**Consequences.**
- Gmail App Password required (2FA enabled, App Password generated under Security).
- Gmail's per-day send limit (~500 free / 2000 Workspace) is a hard ceiling.
- DKIM / SPF / DMARC signing tied to Gmail; less flexibility for domain branding.

---

## ADR-012 — Idempotency on webhook & purchase create

**Context.** Flip webhooks may retry. Users may double-click "Beli paket".

**Decision.**
- `POST /api/purchases/create` is idempotent on `(userId, packageId, status='pending', expiresAt > now)` — returns the existing pending purchase's paymentUrl rather than creating a new bill.
- `POST /api/webhooks/flip` is idempotent on `(billId, terminal_status)` — second call is a 200 no-op.

**Consequences.**
- Lower duplicate-bill noise.
- Harder to replay (e.g. recreate a fresh bill after the old one expires) — handle by allowing recreate when the prior pending purchase is `expired`.
