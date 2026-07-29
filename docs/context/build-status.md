# Build Status

Snapshot of what's been implemented vs what's pending. Updated 2026-05-08.

When resuming work: read this file FIRST to know where to pick up.

## 2026-07-25 — CS support ticketing + live chat + local RAG bot (branch feat/cs-support-ticketing)

- Unified ticket = one live thread (`support_ticket` + `support_message`), status `bot→open→pending→resolved→closed`. Clients open tickets from `/dashboard/support` regardless of account status; staff handle via `/admin/support` (kanban/queue + assign + status). Auth: `tickets.handle` for staff, owner check for clients.
- Near-real-time via **SSE** (`lib/sse.ts`, DB-poll-backed, `X-Accel-Buffering: no` + 15s heartbeat, no nginx change) with EventSource + 4s polling fallback. Attachments (JPG/PNG/PDF ≤5MB) under the `support/*` file bucket. Canned replies, SLA badges, CSAT, and reports (`/admin/support/reports`).
- **Local RAG bot (server-only AI, no external token):** ticket starts in `bot` phase; the client can escalate to CS ("Hubungi CS"), carrying the transcript. Embeddings via `@xenova/transformers` (`Xenova/multilingual-e5-small`, in-process), vectors in Mongo (`support_knowledge`, cosine in JS). Generation via local **ollama** (`lib/ai/llm.ts`, `OLLAMA_MODEL` default `qwen2.5:3b-instruct`) streamed over the same SSE. `SupportBotService` gates on `support.bot.enabled` (kill-switch, default **false**), concurrency semaphore, timeout, and extractive fallback — never blocks the reply or hangs govista. Knowledge managed at `/admin/support/knowledge`.
- Config (seeded via `scripts/seed-support.mjs`): `support.bot.{enabled,min_score,max_concurrency,timeout_ms}`, `support.sla_{first_response,resolution}_minutes`. Knowledge seeded via `scripts/seed-support-knowledge.mjs` (no embeddings; run `POST /api/admin/support/knowledge/reembed` on the server). Env: `OLLAMA_BASE_URL`, `OLLAMA_MODEL`.
- **Server-only AI**: ollama + the embedding model run on the deploy server; local dev keeps the bot disabled. Ticketing/chat work fully without the bot.
- Manual E2E (dev): create ticket → (bot off) straight to CS queue → CS reply streams live to the client tab → attachment upload → resolve → CSAT → reports. With bot on (server + ollama + seeded/re-embedded KB): client message → bot answers from KB → "Hubungi CS" escalates. Not deployed.

## 2026-07-25 — Role management + commission engine (branch feat/role-management-commissions)

- Roles: `user`, `agent`, `head_coordinator`, `customer_service`, `super_admin` (existing `admin` migrated to `super_admin`). Central permission matrix at `lib/auth/permissions.ts` (`PermissionMatrix`) consumed by `AuthGuards.withPermission` (API) and `PageGuards.requirePermission` (SSR). Sidebar reads the active role from `useSession` and renders per-role nav.
- Commission engine (`lib/services/CommissionService.ts`, `commission` collection): developer + head coordinator rows on each paid purchase, nett-based (PPN 11% backed out), idempotent per `(purchaseId, beneficiaryType)`. Admin ledger at `/admin/commissions`; sweep reconcile in `/api/cron/sweep` + `/api/admin/sweep`.
- Referral: client registration (`/register`) requires an active agent OR head-coordinator code (HC code = direct-under-coordinator, agent column empty). Agent registration at `/register/agent` requires a coordinator code; agents skip questionnaire/KYC. Live check via `/api/referral/validate`. `ReferralService` replaces the retired affiliate referral primitives.
- PPN: purchases snapshot `taxes {ppnPct, ppnAmount, nettAmount}` at create (11% inclusive back-out). Financial report v2 shows gross/PPN/nett + per-party commission breakdown + company nett; new per-agent sales report (`/admin/reports/sales`).
- Surfaces: `/admin/roles` (staff mgmt), coordinator `/team/*` (tabbed Manajemen User with direct-client support), agent `/sales/*`. CS sees KYC + purchases + all users; KYC detail shows the client's agent.
- Legacy affiliate system retired (pages/APIs/service/model deleted; `affiliate_commission` collection + historical NOTIF_TYPES kept).
- Migrations (run once per env): `scripts/migrate-roles.mjs`, `scripts/backfill-purchase-taxes.mjs`. Tests via `npm run test` (vitest). Not deployed.

## Foundation — DONE

- Next.js 15 (Pages Router) + TypeScript strict + Tailwind + shadcn theme
- Path aliases (`@/*`) wired
- ESLint + tsc clean (no errors, no warnings)
- Production build passes
- `.env.local` populated (Gmail SMTP, MongoDB shared cluster, generated NextAuth/Activation/Flip-sim secrets)
- `.env.local.example` mirrors keys

### Verified live

- **MongoDB connection** to shared cluster (db `govista`) — `Db.connect()` works
- **Gmail SMTP** (`no-reply@pk-ent.com`) — `Mailer.verify()` returns ok
- `GET /api/health` returns `{ mongo: ok, smtp: ok, flipMode: simulator, privyMode: simulator }`

## Models (Mongoose) — DONE

All under `lib/db/models/`. Each has explicit `collection: "snake_case_singular"`.

| Collection | Model file | Indexes |
|---|---|---|
| `user` | `User.ts` | email unique, status, role, referralCode unique sparse |
| `agreement` | `Agreement.ts` | version unique, isActive |
| `questionnaire_question` | `QuestionnaireQuestion.ts` | (isActive, order) |
| `questionnaire_response` | `QuestionnaireResponse.ts` | userId, (userId, submittedAt desc) |
| `activation_token` | `ActivationToken.ts` | tokenHash unique, (userId, consumedAt), TTL on expiresAt+1h |
| `system_config` | `SystemConfig.ts` | key unique |
| `notification_log` | `NotificationLog.ts` | (userId, createdAt desc), (status, createdAt) |
| `kyc_document` | `KycDocument.ts` | (userId, docType, status), (status, uploadedAt) |
| `audit_log` | `AuditLog.ts` | (targetUserId, createdAt desc), (action, createdAt desc) |
| `service_package` | `ServicePackage.ts` | (isActive, type), (name) |
| `purchase` | `Purchase.ts` | purchaseNo unique, (userId, createdAt desc), (status), (flip.billId) sparse |
| `subscription` | `Subscription.ts` | purchaseId unique, (userId, status), (endDate, status) |
| `sim_flip_bill` | `SimFlipBill.ts` | billId unique, (status, createdAt desc) |
| `sim_privy_doc` | `SimPrivyDoc.ts` | docId unique, (status, createdAt desc) |

Re-exports in `lib/db/models/index.ts`.

**Client-safe enum file:** `lib/db/types.ts` — plain TS string-literal arrays for `PackageType`, `UserRole`, `UserStatus`, `KycDocType`, `KycDocStatus`. Import from here in components/pages to avoid pulling mongoose into client bundles. Server code keeps `import { ... } from '@/lib/db/models'`.

## Services (class-based) — DONE

Under `lib/services/`:

- `RegistrationService.register()` — agreement-version check, email-uniqueness, bcrypt(12), create user with status `pending_questionnaire`, normalize phone to `62xxx`
- `QuestionnaireService.listActive()`, `submit()` — scoring with options.score, transition `pending_questionnaire → pending_activation`, auto-trigger activation email
- `ActivationService.issueAndSend()`, `consume()`, `resend()` — random 32-byte token, sha256 at-rest, TTL via env, transition `pending_activation → pending_onboarding`
- `NotificationService.sendEmail()` — log to `notification_log` (queued/sent/failed), wrap `Mailer.send()`
- `SystemConfigService.get()`, `set()` — typed key-value
- `KycService.submit()` — validate file size/mime, save to `storage/kyc/<userId>/`, supersede prior pending docs, write `kyc_document` rows, persist profile fields (DOB/address/occupation/income/NPWP), transition `pending_onboarding | kyc_rejected → pending_kyc_review`
- `KycReviewService.approve(input)` — flips all pending docs to `approved`, user → `active`, audit `kyc.approve`, sends email + WA `kyc_approved`
- `KycReviewService.reject(input)` — selected docs → `rejected` w/ reason, others pending → `approved`, user → `kyc_rejected` w/ `kycRejectionReason`, audit `kyc.reject`, sends email + WA `kyc_rejected` w/ retryUrl
- `UserAdminService.suspend(actor, targetId, reason?)` — flips `*→suspended` (admin role rejected), audit `user.suspend` w/ previousStatus + reason, sends email + WA `account_suspended`
- `UserAdminService.reinstate(actor, targetId)` — flips `suspended→active`, audit `user.reinstate`, sends email + WA `account_reinstated`
- `UserAdminService.resetPassword(actor, targetId)` — generates 12-char alphanumeric password (look-alike-free alphabet), bcrypt(12), audit `user.reset_password`, sends email + WA `password_reset` (admin never sees the temp password)
- `UserAdminService.resendActivation(actor, targetId)` — only `pending_activation`; reuses `ActivationService.resend()`; audit `user.resend_activation`
- `ProductService` — `list(filter)`, `getById`, `create`, `update`, `setActive`, `uploadImage` (writes to `storage/products/<packageId>/<uuid>.<ext>`, replaces previous), `listActiveForUsers`, `getActiveForUserById` (always filtered to `isActive:true`)
- `PurchaseService.create(userId, packageId)` — idempotent on (userId, packageId, pending, not-expired); snapshots package fields, generates purchaseNo `PUR-YYMMDD-<6char>`, calls `Flip.client().createBill()`, persists; returns `{purchaseId, purchaseNo, paymentUrl}`
- `PurchaseService.fulfillFromWebhook(payload)` — looks up by billId, idempotent on terminal state; on `SUCCESSFUL`: status→paid, paidAt set, creates Subscription (unique on purchaseId), enqueues email + WA `purchase_paid`; on `FAILED`/`EXPIRED`: status update only
- `PurchaseService.sweepExpired()` — utility to flip pending→expired past expiresAt (for cron later)
- `ReportsService.moneyReport(from, to)` — aggregates `purchase` by status; returns gross revenue (sum of paid), counts per status, items list (capped 5000); populated user fields
- `ReportsService.usersReport(from, to, filter?)` — list+aggregate `user` (role:user only) by status + riskCategory; respects optional status/riskCategory filter
- `QuestionnaireAdminService` — `list`, `getById`, `create` (auto-assigns next order), `update` (merges + re-validates), `setActive`, `reorder` (bulkWrite assigns 1..N to provided id list); validates `single_choice`/`multi_choice` requires ≥2 options w/ unique values
- `AgreementAdminService` — `list` (w/ accepted-count via `User.aggregate({agreementVersion})`), `getById`, `create` (draft, isActive=false), `update` (rejected on active), `activate` (bulkWrite: this isActive=true + others false). Validates version format `v?\\d+(\\.\\d+)*`

## API helpers — DONE

`lib/api/`:
- `ApiResponse.ok|error|unauthorized|forbidden|notFound|methodNotAllowed|serverError|validationError`
- `withMethod(['GET','POST',…], handler)` wraps method check + try/catch

Auth guards in `lib/auth/guards.ts` — `AuthGuards.withAuth`, `withRole(role, h)`, `withStatus(allowed[], h)`.

Status machine in `lib/status/machine.ts` — `UserStatusMachine.canAccess(route, status)`, `canTransition(from, to)`, `nextRoute(status)`.

Flip adapter in `lib/flip/index.ts` — `FlipClient` interface; `FlipSimulator` writes `sim_flip_bill` rows + signs HMAC-SHA256 with `FLIP_SIM_SECRET`; `FlipReal` placeholder (Phase 2). Selected via `FLIP_MODE` env (`Flip.client()` singleton).

Privy adapter in `lib/privy/index.ts` — `PrivyClient` interface; `PrivySimulator` actually renders PDF via `AgreementPdfRenderer` + saves to `storage/sim/privy/<docId>.pdf` + signs HMAC-SHA256 with `PRIVY_SIM_SECRET` (fallback `NEXTAUTH_SECRET`) + `applyEMeterai` (overlays simulated red-bordered e-meterai stamps + signed-by labels + DIGITAL watermark, saves as `-signed.pdf`); `PrivyReal` placeholder Phase 2. Invocable via admin `/api/admin/sim/privy/test`.

PDF renderer in `lib/pdf/AgreementPdfRenderer.ts` — pure-JS via `pdf-lib`. Renders A4 from agreement title + body (markdown-ish: `##` headings + paragraph splits + `{{ variable }}` substitution). Signature block at bottom of last page. Page footer w/ count.

DNS pin in `lib/db/client.ts` — `dns.setServers(['8.8.8.8','1.1.1.1'])` runs once at module load. Reason: Atlas `mongodb+srv://` URIs require DNS TXT lookup; system resolvers occasionally time out → mongoose surfaces a misleading "IP whitelist" error. Pin to public DNS to make connection deterministic.

CSV builder in `lib/csv.ts` — `Csv` class with RFC-4180 quoting + UTF-8 BOM (so Excel detects encoding). Used by report exports.

Report range parser in `lib/services/reportRange.ts` — `parseRange({from, to})` defaults to current calendar month if either bound missing; rejects inverted ranges; `rangeForFilename()` formats for download filenames.

## API routes — DONE

| Route | Verb | Notes |
|---|---|---|
| `/api/health` | GET | sanity: mongo + smtp |
| `/api/agreements/active` | GET | returns currently active agreement |
| `/api/register` | POST | zod-validated; returns `{ userId, redirect }` |
| `/api/register/activate` | POST | consume token, transition to onboarding |
| `/api/register/resend-activation` | POST | always returns ok (no email enumeration) |
| `/api/questionnaire` | GET | auth-gated; lists active questions WITHOUT scores |
| `/api/questionnaire/submit` | POST | auth-gated; validates required, scores, transitions, emails |
| `/api/kyc/upload` | POST | multipart (formidable); status-gated `pending_onboarding \| kyc_rejected`; validates profile (zod) + ktp + selfie (max 5MB; ktp jpg/png/pdf, selfie jpg/png) |
| `/api/files/[...path]` | GET | auth-gated stream; only owner or admin can read `kyc/*`; segment-level path-traversal rejection; `Cache-Control: no-store` |
| `/api/admin/kyc` | GET | admin role; filter `status` (pending_kyc_review/active/kyc_rejected/all), search `q`, sort by `kycSubmittedAt` asc |
| `/api/admin/kyc/[userId]/review` | POST | admin role; discriminated body `{decision:"approve"}` or `{decision:"reject", rejectedDocTypes[], reason}` |
| `/api/admin/users` | GET | admin role; filter `status` (any UserStatus or "all"), `role` (user/admin/all), search `q` (email/name/phone) |
| `/api/admin/users/[id]/suspend` | POST | admin role; body `{reason?}`; rejects admin targets |
| `/api/admin/users/[id]/reinstate` | POST | admin role; only `suspended` → 409 otherwise |
| `/api/admin/users/[id]/reset-password` | POST | admin role; rejects admin targets; password auto-emailed/WA'd, never returned in response |
| `/api/admin/users/[id]/resend-activation` | POST | admin role; only `pending_activation` → 409 otherwise |
| `/api/admin/products` | GET/POST | admin; list w/ filters (status/type/q) + create (zod) |
| `/api/admin/products/[id]` | GET/PATCH/DELETE | admin; full doc + partial update; DELETE = soft archive (isActive:false) |
| `/api/admin/products/[id]/image` | POST | admin; multipart `image`; max 5MB; jpg/png/webp; replaces existing |
| `/api/products` | GET | auth (any user); list active only, filter by type |
| `/api/products/[id]` | GET | auth (any user); active only |
| `/api/files/[...path]` | GET | extended: `kyc/*` (owner/admin only) + `products/*` (any authed user) |
| `/api/purchases/create` | POST | status-gated `active` + role `user`; idempotent; returns `{purchaseId, purchaseNo, paymentUrl}` |
| `/api/purchases` | GET | auth; user's own purchases (newest first, max 50) |
| `/api/subscriptions` | GET | auth; user's subscriptions w/ hydrated package info |
| `/api/webhooks/flip` | POST | NO auth — verified by HMAC-SHA256 of raw body (`x-sim-signature` for sim, `x-callback-token` reserved for real); idempotent on terminal state; returns 200 on noop replays |
| `/api/sim/flip/[billId]/[action]` | POST | sim-only (404 in real mode); flips bill status + builds Flip-shaped payload + signs + loops back to `/api/webhooks/flip` |
| `/api/admin/reports/money` | GET | admin; date range (default current month); summary + items |
| `/api/admin/reports/money.csv` | GET | admin; CSV download w/ proper Content-Disposition; UTF-8 BOM |
| `/api/admin/reports/users` | GET | admin; date range + status + riskCategory filter; summary + items |
| `/api/admin/reports/users.csv` | GET | admin; CSV download |
| `/api/admin/questionnaire` | GET/POST | admin; list (incl inactive) + create |
| `/api/admin/questionnaire/[id]` | GET/PATCH/DELETE | admin; partial update + soft-archive |
| `/api/admin/questionnaire/reorder` | POST | admin; bulk reorder via ordered id list |
| `/api/admin/questionnaire/scoring` | GET/POST | admin; read/write `risk_score.thresholds` via SystemConfig; rejects `aggressive ≤ moderate` |
| `/api/admin/agreements` | GET/POST | admin; list w/ accepted-count; create draft |
| `/api/admin/agreements/[id]` | GET/PATCH | admin; partial update (rejected on active version) |
| `/api/admin/agreements/[id]/activate` | POST | admin; idempotent activation; deactivates others |
| `/api/admin/sim/flip` | GET | admin; sim-only (404 in real); list sim_flip_bill w/ hydrated purchase + user info |
| `/api/admin/sim/privy` | GET | admin; sim-only; list sim_privy_doc w/ signers + tokens (admin can copy sign URLs) |
| `/api/admin/sim/privy/test` | POST | admin; create test signing flow from existing user + agreement; returns docId + signerUrls |
| `/api/admin/sim/privy/[docId]/force-sign` | POST | admin; bypass token check, mark all signers signed (proxies to sim sign API w/ `force=admin`) |
| `/api/sim/privy/[docId]/pdf` | GET | public no-auth, sim-only; streams the doc PDF (original or signed) |
| `/api/sim/privy/[docId]/sign` | POST | public; `?token=` token-gated; on all-signed: `applyEMeterai` + fire signed webhook + status→signed |
| `/api/webhooks/privy` | POST | NO auth — HMAC verified; phase-1 scaffold (logs + idempotent ack); Phase 2 will fulfill agreement_signing record |
| `/api/auth/[...nextauth]` | * | Credentials provider; blocks `pending_activation` & `suspended`; updates `lastLoginAt` on success |

## UI — DONE

### Primitives (`components/ui/`)
`Button` (default/destructive/outline/secondary/ghost/link variants), `Input`, `Label`, `Textarea`, `Skeleton` (animate-pulse, ocean tint).

### Layouts
- `components/auth/AuthSplitLayout.tsx` — 2-col, ocean gradient panel left + form right (mobile: panel hides, logo on top)
- `components/dashboard/DashboardLayout.tsx` — sidebar + sticky header + main
- `components/dashboard/Sidebar.tsx` — role-aware menu (USER_NAV vs ADMIN_NAV), active highlight, mobile slide-in via `useUiStore.sidebarOpen`
- `components/dashboard/Header.tsx` — page title, bell with unread dot placeholder, user dropdown (initials avatar, profile/signout)

### Onboarding components (`components/onboarding/`)
- `StepProgress.tsx` — horizontal step indicator, ocean palette, check icon for done
- `FileDropzone.tsx` — drag-and-drop + click-to-pick, image preview / pdf icon, size/MIME guard, single-file

### KYC-status / Admin components
- `components/kyc-status/StatusTimeline.tsx` — vertical timeline, done/current/upcoming states
- `components/admin/UserActionMenu.tsx` — admin action panel (suspend/reinstate/reset/resend) + confirmation modals; renders only the actions valid for current status
- `components/admin/ProductForm.tsx` — reusable create/edit form; image upload only enabled after first save (so we have a stable id for the file path)
- `components/admin/DateRangePicker.tsx` — from/to inputs + quick-range buttons (bulan ini / bulan lalu / 30 hari / YTD); exports `defaultRange()` (current month)
- `components/admin/QuestionForm.tsx` — reusable create/edit form for questionnaire questions; auto-syncs option `value` from `label` (slugified) until user manually edits
- `components/admin/AgreementForm.tsx` — reusable form w/ Edit/Preview tabs (paragraph-aware preview); `readOnly` mode rendered for active versions

### Brand
`components/brand/Logo.tsx` — text wordmark "govista", `size` variants, ocean colors.

## Pages — DONE

| Path | Behavior |
|---|---|
| `/` | server-side redirect: no session → `/login`; with session → `UserStatusMachine.nextRoute()` |
| `/login` | 2-col layout; redirects authed users to nextRoute; banners for `?registered=1` / `?check_email=1` / `?activated=1` |
| `/register` | 2-col layout; fetches active agreement (with skeleton); modal preview; submits to `/api/register` |
| `/questionnaire` | gated `pending_questionnaire`; renders single/multi choice only (no freetext); skeleton during fetch |
| `/activate/[token]` | server-side consume; success / expired / used / invalid views |
| `/onboarding` | gated `pending_onboarding` / `kyc_rejected`; 4-step wizard (profile → KTP → selfie → review/submit), prefills from existing user record, shows `kycRejectionReason` banner when re-onboarding; submits multipart to `/api/kyc/upload` |
| `/kyc-status` | gated `pending_kyc_review` only; progress timeline (registered → questionnaire → activated → KYC submitted → review (current) → approved) + per-doc status cards; `?just_submitted=1` shows success banner |
| `/dashboard` | gated `active` only; admins redirected to `/admin`; greeting + 3 stat cards |
| `/admin` | admin role required; 5 KPI cards (pending KYC, active users, rejected, total, failed notifs) live-counted from DB |
| `/admin/kyc` | admin queue list; tabs (pending/rejected/active/all) + search; click row → detail |
| `/admin/kyc/[userId]` | admin detail; profile + doc cards (with image preview / pdf icon, opens in new tab via `/api/files/`) + approve/reject panel; reject form: per-doc checkbox + reason textarea |
| `/admin/users` | admin user list; status tabs (all/active/review-kyc/kyc-rejected/suspended/pending-activation) + search by email/name/phone; click → detail |
| `/admin/users/[id]` | admin detail with 4 tabs: Profil (identity+address+risk+history), KYC (docs + link to review panel), Aktivitas (audit log + lastLoginAt), Notifikasi (email+WA log w/ status); plus `UserActionMenu` for suspend/reinstate/reset/resend |
| `/admin/products` | admin product list; status (all/active/inactive) + type filter + search; thumbnail + IDR price + duration |
| `/admin/products/new` | admin create form (no image upload yet — needs id) |
| `/admin/products/[id]` | admin edit form (full ProductForm) + archive button; `?saved=1` shows toast |
| `/dashboard/products` | user catalog, type-filter chips, card grid w/ image / type badge / IDR price; gated `active` only |
| `/dashboard/products/[id]` | user detail SSR (only `isActive:true` visible); hero image, type badge, price, "Beli paket" CTA wired to `/api/purchases/create` → redirect to paymentUrl, features bullet list, markdown-ish description (paragraph split) |
| `/dashboard/purchases` | user purchase history; status badges; pending purchases get a "Bayar" CTA pointing to paymentUrl; `?success=1` shows confirmation banner |
| `/dashboard/subscriptions` | user subscription cards w/ package image + days-remaining counter; empty-state CTA to catalog |
| `/sim/flip/[billId]` | public no-auth simulator hosted page (404 in real mode); 3 buttons (paid/failed/expired); on paid: redirects to successRedirect after webhook ack; result panel shown for terminal bills |
| `/admin/reports` | hub w/ 2 cards linking to money & users reports |
| `/admin/reports/money` | date range picker + 4 KPI cards (gross revenue, paid count, pending, failed/expired) + transactions table + CSV download button |
| `/admin/reports/users` | date range + status + risk filter + 4 summary cards (total + per risk category) + table + CSV download |
| `/admin/questionnaire` | list grouped by category w/ category dividers; up/down arrow buttons reorder client-side then "Simpan urutan" button POSTs bulk reorder; per-row Edit + Arsipkan/Aktifkan |
| `/admin/questionnaire/new` + `/admin/questionnaire/[id]` | reusable QuestionForm; option editor for choice types (≥2 required, score numeric, label/value validation) |
| `/admin/questionnaire/scoring` | read+save `risk_score.thresholds` via SystemConfig; live preview of classification rules; rejects inverted thresholds; warns existing users keep prior thresholds |
| `/admin/agreements` | list cards per version w/ active highlight + accepted-user count + activate button (confirm dialog) |
| `/admin/agreements/new` | draft form w/ Edit/Preview tabs |
| `/admin/agreements/[id]` | read-only when active, editable when inactive |
| `/admin/simulators` | admin sim observability for both Flip + Privy. Flip: list sim_flip_bill + force paid/failed/expired. Privy: list sim_privy_doc + "Send test agreement" form (pick user + agreement → submit → opens hosted signing page) + force-sign-all triage |
| `/sim/privy/[docId]` | public no-auth simulator hosted signing page (404 in real mode); embeds PDF in iframe; status pills per signer; `?token=` reveals "Tanda tangani sekarang" button only for that signer slot; auto-refresh after sign |

## Seed — DONE

`scripts/seed.mjs` (`npm run seed`) — idempotent:
- 1 agreement v1.0
- 1 system_config: `risk_score.thresholds = { moderate: 30, aggressive: 60 }`
- 16 questionnaire questions (4 categories × 4, all `single_choice`, score 1–4 per option)
- 1 admin user `admin@govista.local` — password printed ONCE on creation; not stored anywhere else; rotate via UI after first login

## End-to-end tested

- POST /api/register valid → 201 `pending_questionnaire`
- POST /api/register dup-email → 409 EMAIL_TAKEN
- POST /api/register invalid → 422 with field-level errors
- GET /api/agreements/active → returns body
- All redirects (`/`, `/login`, `/dashboard`) wire correctly
- POST /api/kyc/upload (multipart, valid profile + ktp + selfie) → status flips `pending_onboarding → pending_kyc_review`, profile fields persisted, 2 `kyc_document` rows in `pending_review`, files written to `storage/kyc/<userId>/`
- GET /api/files/kyc/<userId>/* — owner 200 with correct mime/size, foreign userId 403, non-kyc bucket 403, path-traversal (`../`, URL-encoded) 404
- POST /api/kyc/upload unauthenticated → 401, status-mismatched user → 403
- /admin overview KPI counts live from DB (verified against synthetic users)
- POST /api/admin/kyc/[userId]/review approve → user `active`, all pending docs `approved`, audit `kyc.approve`, email **sent**, WA **sent** (Fonnte returned ok)
- POST /api/admin/kyc/[userId]/review reject (selfie only, with reason) → user `kyc_rejected`, selfie `rejected`+reason, ktp auto-`approved`, audit `kyc.reject` w/ metadata, email + WA sent
- Rejected user logs in → lands at /onboarding with rejection banner showing exact reason
- /api/admin/users + /admin/users + /admin/users/[id] render and filter correctly
- Suspend → user can't login (`ACCOUNT_SUSPENDED`) → reinstate → user can login again, `lastLoginAt` updated; both sides write audit + email + WA
- Reset password → old password rejected, new password works (verified by login); admin never sees the password — auto-delivered to email + WA
- Resend activation: ok on `pending_activation`, 409 NOT_PENDING_ACTIVATION on other statuses; reuses `ActivationService.resend()` (creates fresh token)
- Product CRUD end-to-end: admin create (incl features array) → user catalog shows it → image upload via multipart → SSR detail page renders → archive flips it out of user-side → patch reactivates while keeping imageKey
- File serving: `products/*` accessible to any auth user (200 + correct mime); `kyc/*` still owner/admin only
- Purchase end-to-end: create → idempotent on retry → /sim/flip/<billId> renders → simulate paid → webhook fires server-to-server → purchase.paid + Subscription.active + email + WA sent → /dashboard/purchases & /dashboard/subscriptions reflect state
- Failed path: webhook flips purchase→failed, NO subscription created
- Expired path: webhook flips purchase→expired, NO subscription created
- Webhook idempotency: replay of paid payload returns `{handled:false, state:noop}` (already terminal)
- Webhook signature verification: bad signature → 401 INVALID_SIGNATURE
- Money report aggregations: gross revenue sums only `paid` purchases; pending/failed/expired counted but excluded from revenue
- Users report filters compose: date range + status + riskCategory all narrow the result set; aggregations recomputed per filter
- CSV exports: UTF-8 BOM in first byte, RFC-4180 quoting, Content-Disposition filename includes range
- Report range validation: inverted (from > to) rejected with 400 RANGE_INVERTED
- Questionnaire admin: list returns 16 seeded (4 per category); create + PATCH + reorder + DELETE (soft archive) all working
- Questionnaire validation: single_choice with 1 option rejected (OPTIONS_MIN_2_REQUIRED)
- Scoring thresholds: GET returns current, POST persists via SystemConfig; inverted values (aggressive ≤ moderate) rejected at zod level
- Agreements: list shows v1.0 + accepted count; create v9.0 draft; activate v9.0 → `/api/agreements/active` flips to v9.0; PATCH on active rejected `CANNOT_EDIT_ACTIVE`; reactivating v1.0 reverts; PATCH on inactive succeeds; body <50 chars rejected

NOT yet end-to-end tested from UI (manual): full questionnaire submit + activation email click; KYC submission via the actual wizard UI in browser; admin clicking approve/reject buttons in the UI panel. The flows are wired and the underlying APIs are smoke-tested; needs visual UI verification on resume.

## Pending — Phase 1 milestones

In order (next session can start anywhere):

### Milestone 5 — Onboarding KYC — DONE 2026-05-08

Shipped: `kyc_document` model, `KycService`, `POST /api/kyc/upload` (formidable), `GET /api/files/[...path]` auth-gated stream, 4-step wizard at `/onboarding` with prefill + rejection banner, end-to-end smoke tested. Pending sub-task: WA notif on submit (waiting Fonnte key — track under cross-cutting).

### Milestone 6 — Admin KYC review — DONE 2026-05-08

Shipped: `audit_log` model, `Fonnte` adapter (real WA via env), `NotificationService.sendWhatsApp` (best-effort, logs to `notification_log`), `KycReviewService` (approve+reject), email templates `kycApproved`/`kycRejected`, WA templates, API `GET /api/admin/kyc` + `POST /api/admin/kyc/[userId]/review`, pages `/admin` (KPI overview), `/admin/kyc` (queue), `/admin/kyc/[userId]` (detail+review panel). Reject is per-doc + reason (so re-upload UX clear). Admin role redirects from `/` and `/dashboard` to `/admin`. Smoke-tested end-to-end including real WA delivery.

### Milestone 7 — Admin user management — DONE 2026-05-08

Shipped: `UserAdminService` (suspend/reinstate/resetPassword/resendActivation), 5 admin user APIs, `/admin/users` (list+filter+search), `/admin/users/[id]` (4 tabs: Profil/KYC/Aktivitas/Notifikasi + UserActionMenu), email+WA templates `password_reset`/`account_suspended`/`account_reinstated`, `lastLoginAt` tracking on auth, audit action `user.resend_activation` added. Admin actions are permission-aware (admin targets cannot be suspended/reset). Subscriptions/purchases tabs intentionally skipped — depend on M8/M9; will add when those land.

### Milestone 8 — Product CRUD + catalog — DONE 2026-05-08

Shipped: `service_package` model + indexes, `ProductService`, full admin CRUD `/api/admin/products` (+image), user-facing `/api/products` (active only), pages `/admin/products` + `new` + `[id]` (with image upload), `/dashboard/products` catalog grid + `/dashboard/products/[id]` detail. `/api/files/` extended for `products/*` bucket. Soft-archive only (no hard delete). "Beli paket" CTA placeholder — wired in M9. Bundle-size cleanup: extracted plain TS enum file `lib/db/types.ts` to keep mongoose out of client bundles (272kB → 124kB on /dashboard/products).

### Milestone 9 — Flip simulator + purchase + subscription — DONE 2026-05-08

Shipped: 3 models (purchase/subscription/sim_flip_bill), Flip adapter (interface + simulator + signing utility, Real placeholder Phase 2), `PurchaseService` (idempotent create + webhook fulfillment + sweep), email + WA `purchase_paid` template, all APIs (create/list/webhook/sim trigger/subscriptions), pages (`/dashboard/products/[id]` CTA wired, `/dashboard/purchases`, `/dashboard/subscriptions`, `/sim/flip/[billId]`). End-to-end smoke tested incl. failed/expired paths, webhook idempotency, signature rejection. Cron-style `sweepExpired()` available but no scheduler wired Phase 1.

### Milestone 10 — Reports — DONE 2026-05-08

Shipped: `ReportsService` (money + users aggregations, capped 5000 rows), `Csv` builder (UTF-8 BOM + RFC-4180), 4 APIs (json + csv per report), 3 pages (`/admin/reports` hub, `/admin/reports/money`, `/admin/reports/users`), `DateRangePicker` component w/ quick-range buttons. End-to-end smoke tested incl. filter composition + CSV format + range validation. Excel export deferred — CSV opens fine in Excel and zero deps; can switch to `xlsx`/`exceljs` library if styling/formulas needed.

### Milestone 11 — Questionnaire admin CRUD — DONE 2026-05-08

Shipped: `QuestionnaireAdminService`, 4 admin APIs (CRUD + reorder + scoring), 4 pages (list/new/edit/scoring), reusable `QuestionForm` w/ option editor (auto-slugify value from label). Reorder uses up/down arrows (zero-dep, mobile-friendly) + bulk save. Question types in admin form include text/numeric for forward-compat, but only single_choice/multi_choice currently render in user-side `/questionnaire` (per Wisnu's "no freetext" rule). Scoring page warns existing users keep prior thresholds.

### Milestone 12 — Agreements admin CRUD — DONE 2026-05-08

Shipped: `AgreementAdminService` (CRUD + atomic activate via bulkWrite), 3 admin APIs (CRUD + activate), 3 pages (list + new + detail), reusable `AgreementForm` w/ Edit/Preview tabs. Active versions are read-only (encourages create-new-version-on-revision; preserves immutability of what users accepted). Edit only on inactive. Accepted-count surfaces how many users accepted each version. End-to-end smoke tested.

---

# Phase 1 — COMPLETE 🎉

All 12 milestones shipped. The full happy path runs end-to-end on a fresh dev install:
register → questionnaire → activate (email link) → onboarding KYC → admin review → buy package → simulate Flip paid → subscription active. Admin can manage users, KYC queue, products, questionnaire+scoring, agreements versioning, and run money/users reports with CSV export.

## Cross-cutting polish (post-Phase 1)

Done after the main milestones to close known gaps:

- **WA notif on KYC submit** — `KycService.submit` now fires WA via `NotificationService.sendWhatsApp` ("Dokumen KYC diterima…"). Email sengaja di-skip karena admin review email sudah cover next step.
- **`/admin/simulators`** — admin observability for `sim_flip_bill`. Lists pending bills + force paid/failed/expired buttons (call existing `/api/sim/flip/[billId]/[action]`). Auto-disabled when `FLIP_MODE=real`. Sidebar nav added.

**Manual transfer payment (backup ke Flip) — DONE 2026-05-13:**
- **Why**: Flip belum diverifikasi untuk pembayaran nyata, butuh jalur backup agar bisa terima pembayaran customer di production.
- Purchase model: new status `awaiting_review`, new field `paymentMethod` (enum `flip`|`manual_transfer`, default `flip` for legacy) + embedded `manualTransfer` sub-doc (proofKey, proofMime, proofUploadedAt, reviewedAt, reviewedBy, rejectionReason). Index `(paymentMethod, status)` for admin queue.
- New SystemConfig keys (seeded via `npm run seed`):
  - `payment.default_method` = `"manual_transfer"` (admin can flip via `/admin/config` later)
  - `payment.manual_transfer` = `{ bank: "BCA", accountNumber: "4978330353", accountName: "Vistamaju Penasihat Berjangka", instructions: … }`
- `PurchaseService` flow changes:
  - `resolveDefaultPaymentMethod()` reads config, fallback `manual_transfer`.
  - `create()` writes `paymentMethod` snapshot on the purchase. Idempotent reuse: pending manual returns internal `/dashboard/purchases/<id>/pay`.
  - `completeSignature()` returns `paymentUrl: null` for manual_transfer (skips Flip bill). Privy webhook type accepts nullable.
  - `markPaid` refactored — extracted `fulfillPaidPurchase()` shared between Flip webhook + admin approve.
  - `submitProof(userId, purchaseId, file)` — multipart save to `storage/purchase_proof/<purchaseId>/<uuid>.<ext>`, validates owner + status pending/awaiting_review + mime jpg/png/pdf + size ≤5MB. Flips status `awaiting_review`. Sends "Bukti diterima" notif (email + WA + in-app) to user.
  - `approveManual(actor, purchaseId)` — sets paid + paidAt, audit `purchase.approve_manual`, calls `fulfillPaidPurchase`. Idempotent if already paid.
  - `rejectManual(actor, purchaseId, reason)` — sets failed + rejection reason, audit `purchase.reject_manual`, sends rejection notif (email + WA + in-app `purchase_failed`).
- New NotifType: `purchase_failed`, `purchase_proof_received`.
- New AuditAction: `purchase.approve_manual`, `purchase.reject_manual`.
- New email/WA templates: `purchaseProofReceived`, `purchaseManualRejected`.
- New APIs:
  - User: `POST /api/purchases/[id]/proof` (multipart, formidable, owner+pending only), `GET /api/purchases/[id]` (own purchase detail)
  - Admin: `GET /api/admin/purchases` (filter status + method + search by purchaseNo/user), `GET /api/admin/purchases/[id]`, `POST /api/admin/purchases/[id]/approve`, `POST /api/admin/purchases/[id]/reject`
  - `/api/files/[...path]` extended with `purchase_proof/*` bucket (owner via Purchase.manualTransfer.proofKey + admin).
- New pages:
  - User: `/dashboard/purchases/[id]/pay` — SSR loads bank config from SystemConfig, shows bank/norek/atas-nama with copy buttons, FileDropzone (jpg/png/pdf, 5MB), submit disabled until file picked. After upload: shows awaiting_review state with timestamp + retry option. Handles failed state with rejection reason.
  - Admin: `/admin/purchases` (queue tabs awaiting_review/pending/paid/failed/all + search), `/admin/purchases/[id]` (purchase + user + proof preview image/PDF + approve/reject panel + audit trail link).
- Sidebar: admin nav gains "Pembelian" (`/admin/purchases`).
- `/dashboard/purchases` list: shows method-aware action button — manual_transfer pending → Link to `/pay`, awaiting_review → "Lihat status", flip pending → external paymentUrl. Failed manual shows rejection reason inline.
- Build verified clean: tsc + lint + production build pass. /dashboard/purchases/[id]/pay = 3.66kB / 128kB.

**Rich text editor + content detail page — DONE 2026-05-09:**
- WYSIWYG editor via **Tiptap** (free MIT, headless, ProseMirror-based) — chosen instead of TinyMCE (paid). Deps: `@tiptap/react @tiptap/pm @tiptap/starter-kit @tiptap/extension-link @tiptap/extension-placeholder` + `isomorphic-dompurify` for XSS safety + `@tailwindcss/typography` for `prose` styles.
- `components/ui/RichEditor.tsx` — Tiptap editor with toolbar (Bold/Italic/Code, H2/H3, lists, blockquote, link prompt, undo/redo, clear-format). Outputs HTML. SSR-safe via `immediatelyRender: false`.
- `lib/html/sanitize.ts` (`HtmlSanitizer.clean()` + `toPlainText()`) — allow-list of formatting tags (no scripts/iframes); external links forced rel=noopener noreferrer nofollow target=_blank. Sanitization runs at write time in `PackageContentService.create/update` AND at render time in `<RichContent>`.
- `components/ui/RichContent.tsx` — sanitized `dangerouslySetInnerHTML` w/ Tailwind `prose` classes (ocean theme).
- `ContentForm` body field replaced with `RichEditor` (riskNote stays Textarea). Body now stored as HTML.
- Tailwind config gained `@tailwindcss/typography` plugin.
- User-side: `/dashboard/packages/[id]/content/[contentId]` — full content detail SSR (gated via `getForSubscriber`), header sesuai tipe (signal direction colored / post hero w/ package context), full HTML body via `<RichContent>`, full result block. Feed cards di `/dashboard/packages/[id]` jadi `<Link>` yang clickable, body preview pakai `HtmlSanitizer.toPlainText()` (line-clamp 2-3) + "Baca selengkapnya →" CTA.
- Admin content pages bundled with Tiptap (~250kB First Load JS). User pages stay lean (~136kB) — only dompurify needed there.

**Package content (signal trading + posts) — DONE 2026-05-09:**
- `package_content` model: type=signal|post, embedded `signal` sub-doc (pair, direction BUY/SELL, entry, stopLoss, takeProfit[], timeframe, riskNote, status active/closed/cancelled, optional result {closedAt, outcome tp1|tp2|tp3|sl|breakeven|manual, pips, note}). Draft/published/archived state via `isPublished` + `publishedAt` + `archivedAt`.
- Indexes: (packageId, isPublished, publishedAt desc), (packageId, type, isPublished), (signal.status, isPublished)
- New plain-TS enums in `lib/db/types.ts`: `PACKAGE_CONTENT_TYPES`, `SIGNAL_DIRECTIONS`, `SIGNAL_STATUSES`, `SIGNAL_OUTCOMES`. Re-exported by models.
- `PackageContentService` (class): admin listForAdmin/getByIdForAdmin/create/update/publish/unpublish/archive/closeSignal; subscriber listForSubscriber/getForSubscriber gated via `hasAccess(userId, packageId, role)` (admin always allowed; user requires `Subscription{status:active, endDate>now}` on that package). Best-effort `notifySubscribers` fan-out on publish (in-app notif type `package_content_published`).
- New NotifType `package_content_published` (enum extension in UserNotification).
- Reusable form: `components/admin/ContentForm.tsx` — type-aware (signal panel only when type=signal), TP array editor, publish-on-create toggle.
- Reusable schemas/serializer: `lib/api/contentSchemas.ts` (zod) + `lib/api/contentSerializer.ts` (`ContentDto`).
- Admin APIs: `GET/POST /api/admin/products/[id]/content` (list+create), `GET/PATCH/DELETE /api/admin/content/[contentId]`, `POST /api/admin/content/[contentId]/publish|unpublish|close-signal`. All admin-role-gated.
- User APIs: `GET /api/packages/[id]/content` (list, gated), `GET /api/content/[contentId]` (single, gated). 403 NO_SUBSCRIPTION when user lacks active sub.
- Admin pages: `/admin/products/[id]/content` (list w/ status+type filters, inline publish/archive), `/admin/products/[id]/content/new`, `/admin/products/[id]/content/[contentId]` (edit + publish toggle + close-signal panel + result display). "Konten paket" button added on `/admin/products/[id]` edit page header.
- User page: `/dashboard/packages/[id]` — feed konten signals/posts campur, type filter, SignalCard (header BUY/SELL berwarna + entry/SL/TP grid + result block when closed) + PostCard. 403 → forbidden state w/ CTA katalog. Loading skeleton + empty state.
- `/dashboard/subscriptions` cards now clickable (active subs only) → link ke `/dashboard/packages/[packageId]`. Subscriptions API gains `packageId` field.
- ESLint config: added `argsIgnorePattern: "^_"` to no-unused-vars rule (so `_actor` reserved-for-future-audit params don't warn).

**Reset password user-side (self-service) — DONE 2026-05-09:**
- `password_reset_token` model (mirror activation token: tokenHash unique, sha256 at-rest, TTL via index `expireAfterSeconds: 3600`, soft-consume via `consumedAt`, optional `requestedFromIp`)
- `PasswordResetService` (class): `request(email, ip)` silent on miss / wrong-status (no email enumeration); `validate(token)` peek-only for SSR; `consume(token, newPassword)` bcrypt(12) + invalidate-other-tokens-for-user + audit + in-app notif
- TTL 60 menit (constant `RESET_TOKEN_TTL_MINUTES` di service — bisa di-promote ke env kalau perlu)
- Block flows: `pending_activation` (pakai resend activation), `suspended` (don't allow self-recovery). Admin role boleh self-reset.
- 2 audit actions baru: `user.password_reset_request`, `user.password_reset_self`
- 2 APIs: `POST /api/password-reset/request` (always 200 ok, no enumeration), `POST /api/password-reset/consume` (zod-validated newPassword: min 8 + letter + digit, mirror register rules)
- 2 pages: `/forgot-password` (AuthSplitLayout, success state cards), `/reset-password/[token]` (SSR validate via `PasswordResetService.validate` → render form atau error; submit ke `/api/password-reset/consume` → redirect `/login?reset=1`)
- Login page: link "Lupa password?" inline next to password label; banner `?reset=1` confirms password change
- Email + WA template `passwordResetRequest` (link-based — distinct from existing admin reset which sends temp password directly)

## Cross-cutting still pending

All Phase 1 cross-cutting items are now closed. Remaining work is Phase 2:
- Real Flip + real Privy adapter implementations
- Domain consumer for Privy sim (tie e-sig flow into registration flow → set `user.agreementSignedAt` after webhook fires)

### Cross-cutting (any time)

- ✅ WA notifications wired via Fonnte (FONNTE_API_KEY in `.env.local`); KYC submit-side WA still pending (`KycService.submit` only does DB+disk; admin KYC review notif IS wired)
- ✅ Reset password user-side (self-service) — done 2026-05-09
- Real Privy + Flip adapter implementations (Phase 2)
- Google login provider (Phase 2)

## Resume tips for next session

1. `cd ~/Documents/Wisnu/govista && npm run dev` — should boot clean
2. Login as admin (`admin@govista.local`) — password from seed output (printed once; if lost, drop the user and re-seed: `db.user.deleteOne({email:'admin@govista.local'})` then `npm run seed`)
3. Read this file + `flow-registration-onboarding.md` + `flow-kyc-admin-review.md` before milestone 5–6
4. Pick a milestone and announce it before coding
