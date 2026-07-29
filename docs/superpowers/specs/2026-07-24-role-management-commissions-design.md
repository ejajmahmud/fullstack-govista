# Role Management, Commission Engine & Financial Reporting — Design

Date: 2026-07-24
Status: Approved pending user review
Scope: govista (Next.js 15 Pages Router, TypeScript strict, Mongoose, class-based services)

## 1. Overview

Introduce role management controlled by a Super Admin, with three new operational roles (Customer Service, Sales Coordinator / Head Coordinator, Agent/Sales), a two-beneficiary commission engine (Head Coordinator + Developer) on every package purchase, a dedicated agent registration path with mandatory validated referral codes, mandatory agent referral codes for client registration, and a financial report upgrade (commission breakdown per party, PPN 11%, gross vs nett).

The legacy affiliate system (M13) is fully retired and replaced.

Support tickets and live chat for CS are OUT OF SCOPE — next phase. This design reserves permission slots for them.

## 2. Locked decisions

| # | Decision |
|---|----------|
| 1 | Developer = single global entity, no login account; per-package percentage + financial report line |
| 2 | Separate registration path is for AGENTS; coordinator referral code mandatory + DB-validated with explicit rejection |
| 3 | Legacy affiliate system retired entirely (no user-to-user referral commissions) |
| 4 | PPN 11% is INCLUSIVE in package price; reports back out PPN = amount × 11/111; billed amounts unchanged |
| 5 | Existing `admin` role is promoted to `super_admin`; 5 roles total (no separate plain-admin tier) |
| 6 | Ticket support + live chat = separate later phase |
| 7 | CLIENT registration also requires a valid AGENT referral code (no more organic signups) so HC attribution is always complete |
| 8 | RBAC = central permission matrix in code (static matrix, dynamic role assignment) |
| 9 | Commission base = NETT amount (after voucher discount, after PPN back-out) |
| 10 | Client referral codes must belong to an AGENT (clients cannot register directly under a coordinator) |

Known consequence of #7: legacy clients registered without a code have no attribution — their future purchases produce a developer commission only, no HC commission.

## 3. Roles & permission matrix

Roles: `user` (client), `agent`, `head_coordinator`, `customer_service`, `super_admin`.

`USER_ROLES` is defined twice and must be extended in both places: `lib/db/types.ts` (client-safe) and `lib/db/models/User.ts`. `types/next-auth.d.ts` follows via the `UserRole` type. Migration: all existing `role: "admin"` documents become `super_admin`; `scripts/seed.mjs` admin user updated accordingly.

New module `lib/auth/permissions.ts`:

- `PERMISSIONS` as const (union type `Permission`).
- `class PermissionMatrix` with static `can(role: UserRole, permission: Permission): boolean`, backed by `MATRIX: Record<Permission, UserRole[]>`. Deny-by-default: unknown permission or role not listed → false.

| Permission | super_admin | customer_service | head_coordinator | agent | user |
|---|:-:|:-:|:-:|:-:|:-:|
| `roles.manage` | ✅ | — | — | — | — |
| `users.manage` (suspend/reset/etc.) | ✅ | — | — | — | — |
| `users.read.all` (read-only) | ✅ | ✅ | — | — | — |
| `kyc.review` | ✅ | ✅ | — | — | — |
| `purchases.review` | ✅ | ✅ | — | — | — |
| `purchases.read.all` | ✅ | ✅ | — | — | — |
| `team.read` (own agents + their clients) | — | — | ✅ | — | — |
| `sales.read.own` | — | — | ✅ (per agent) | ✅ (own) | — |
| `commissions.manage` | ✅ | — | — | — | — |
| `commissions.read.own` | — | — | ✅ | — | — |
| `packages.manage` (incl. commission pcts) | ✅ | — | — | — | — |
| `reports.financial` | ✅ | — | — | — | — |
| `reports.sales` | ✅ | — | — | — | — |
| `system.manage` (config, audit, notif log, vouchers, brokers, invoices, trading reports, agreements, WPA, simulators, WA test) | ✅ | — | — | — | — |
| `tickets.handle` (reserved, next phase) | ✅ | ✅ | — | — | — |

Principles:

- Data scoping is NOT a permission concern. "Coordinator sees users under their agents" is row-level scoping enforced in API query builders from the session identity (`headCoordinatorId` / `referredBy` chains), never in the matrix.
- Anti-lockout: the last remaining `super_admin` cannot be demoted or suspended (service-level check).
- Every role change writes an audit log entry.
- Client flows keep using the existing `UserStatusMachine` (status gating). Role gating and status gating stay separate, as they are today.

## 4. Data model changes

### 4.1 User

- `role` enum extended to the 5 roles.
- New `headCoordinatorId?: ObjectId ref User` — required when `role === "agent"` (schema conditional `required` + service validation).
- `referredBy` keeps its existing meaning, now specifically "the agent who referred this client".
- `referralCode` is generated ONLY for `agent` (at registration) and `head_coordinator` (at account creation) going forward. Client code generation is removed. Existing client codes stay in the DB but become inert: all code resolution filters by role.
- New index `{ headCoordinatorId: 1 }`.

### 4.2 ServicePackage

- New `headCoordinatorCommissionPct?: number` and `developerCommissionPct?: number` (min 0, max 100). Missing/undefined resolves to 0 — existing packages default to 0, no retroactive commissions.
- No SystemConfig global fallback (deliberately avoids the `affiliate.default_commission_pct` trap where raising a global default silently activates commissions everywhere).
- Exposed in `components/admin/ProductForm.tsx`, `ProductService.ProductInput` + `validate` (0–100), and the admin products API zod whitelist.

### 4.3 Purchase

Two snapshot sub-docs written at `PurchaseService.create`:

- `attribution?: { agentId?: ObjectId; headCoordinatorId?: ObjectId }` — resolved from `buyer.referredBy` when that user has `role === "agent"`, then `agent.headCoordinatorId`. Locked at checkout: transferring an agent to another coordinator later does not change in-flight purchases. Legacy buyers whose `referredBy` points at an ordinary user (old affiliate data) resolve to no attribution.
- `taxes?: { ppnPct: number; ppnAmount: number; nettAmount: number }` — `ppnAmount = round(amount × ppnPct / (100 + ppnPct))` with `ppnPct = 11` read from SystemConfig `tax.ppn_pct` (existing key, default 11); `nettAmount = amount − ppnAmount`. `amount` is already the post-voucher final.

`fulfillPaidPurchase` computes both on the fly for legacy purchases created before this feature (fallback), so pre-deploy checkouts paid after deploy still work.

### 4.4 Commission (new model, collection `commission`)

| Field | Notes |
|---|---|
| `purchaseId` | ref Purchase, required |
| `beneficiaryType` | `"developer"` \| `"head_coordinator"` |
| `beneficiaryUserId` | ref User; required for `head_coordinator`, absent for `developer` |
| `buyerUserId`, `agentId` | attribution context snapshot |
| `packageSnapshot` | `{ name, type, price }` |
| `grossAmount` | purchase.amount |
| `ppnAmount` | from purchase.taxes |
| `baseAmount` | nett (commission base) |
| `pct` | snapshot of the package pct at paid time |
| `amount` | `round(baseAmount × pct / 100)` |
| `status` | `pending → approved → paid` \| `cancelled` |
| `approvedAt`, `paidAt`, `paymentRef`, `cancelledAt`, `cancelledBy`, `cancelReason` | lifecycle metadata |

Indexes: unique compound `{ purchaseId: 1, beneficiaryType: 1 }` (idempotency, allows exactly the two beneficiary rows per purchase); `{ beneficiaryUserId: 1, status: 1 }`; `{ status: 1, paidAt: 1 }`.

### 4.5 Enums

- `AUDIT_ACTIONS` += `role.change`, `user.staff_create`, `agent.transfer`, `commission.approve`, `commission.mark_paid`, `commission.cancel`.
- `NOTIF_TYPES` += `commission_earned`, `commission_paid`, `agent_registered`. Legacy `affiliate_*` values stay in the enum (historical documents).

## 5. RBAC implementation

- `AuthGuards.withPermission(permission, handler)` added to `lib/auth/guards.ts` (401 without session, 403 when `!PermissionMatrix.can(session.user.role, permission)`). All ~70 `withRole("admin")` API usages migrate mechanically to named permissions per the matrix (most map to `system.manage`; KYC/purchase review endpoints map to `kyc.review` / `purchases.review`; reports split into `reports.financial` / `reports.sales`).
- New SSR helper `requirePermissionPage(ctx, permission)` in `lib/auth/` reading role/status LIVE from the DB (same rationale as `requireLiveStatus` — avoids 30 s JWT staleness for demotions) and returning the viewer or a redirect. Replaces the 43 inline `session.user.role !== "admin"` blocks in `pages/admin/**`.
- Scoped API endpoints for coordinator/agent views derive their filters exclusively from the session user id, never from query params.
- Sidebar: `NavItem`/groups become `ROLE_GROUPS: Record<UserRole, NavGroup[]>` in `components/dashboard/Sidebar.tsx`. `withDashboardLayout` stops hardcoding the role per page: the layout reads the actual viewer role from page props (provided by the SSR guard) so shared pages (e.g. `/admin/kyc`) render the correct sidebar for CS vs super admin.
- `UserStatusMachine` stays status-only. Role-aware landing routes: `super_admin → /admin`, `customer_service → /admin/kyc`, `head_coordinator → /team`, `agent → /sales`, `user → existing status-based nextRoute`. Login redirect logic and the landing page portal links use this mapping.
- `pages/api/admin/users/index.ts` role filter enum extended to all roles.

## 6. Registration flows

### 6.1 Shared referral validation

`GET /api/referral/validate?code=X&kind=agent|head_coordinator` → `{ valid, ownerName }`. Valid only when the code belongs to a user with the expected role and status `active` (not suspended). Used live by both registration forms to show "You will register under: <name>".

### 6.2 Client registration (`/register`, modified)

- `referralCode` becomes REQUIRED (zod; UI maxLength aligned to 16 — fixes the existing 32-vs-16 mismatch). `?ref=` prefill kept.
- Server: code must resolve to an ACTIVE user with `role === "agent"`, else 400 `REFERRAL_INVALID` (field-level error). The legacy silent-ignore behavior is removed for clients.
- `referredBy = agent._id`. Client referral code self-generation removed.
- Everything else unchanged: agreement composite, questionnaire → activation → KYC pipeline, WA welcome.

### 6.3 Agent registration (`/register/agent`, new page + `POST /api/register/agent`)

- Fields: fullName, email, phone, password, coordinator referral code (required), agreement checkbox (same tos|privacy composite as clients).
- Server (`RegistrationService.registerAgent`): code must resolve to an ACTIVE `head_coordinator`, else `REFERRAL_INVALID`. Creates user with `role: "agent"`, `headCoordinatorId`, own `referralCode` generated, `status: "pending_activation"`, then `ActivationService.issueAndSend` immediately (agents skip questionnaire and KYC).
- `ActivationService.consume` becomes role-aware: agents transition `pending_activation → active` (clients keep `→ pending_onboarding`).
- WA welcome uses a new agent template; best-effort in-app notification `agent_registered` to the coordinator.
- Recruiting link for coordinators: `/register/agent?ref=CODE`.
- Recovery: existing `resend-activation` endpoint already works by email and is role-agnostic.

## 7. Commission engine

New `lib/services/CommissionService.ts` (class-based, mirrors the proven AffiliateService patterns):

- `createFromPurchase(purchase)` hooked in `PurchaseService.fulfillPaidPurchase` — the single convergence point of both paid paths (Flip webhook `markPaid` and admin `approveManual`) — REPLACING the `AffiliateService.createCommissionFromPurchase` call.
  - Base = `purchase.taxes.nettAmount` (computed fallback when missing).
  - Developer row when `developerCommissionPct > 0`; HC row when `purchase.attribution.headCoordinatorId` exists and `headCoordinatorCommissionPct > 0`. Pcts are read from the package at paid time and snapshotted per row (same timing semantics as the legacy system).
  - Idempotent per row via the unique compound index; duplicate key errors are swallowed.
  - HC row is created regardless of the HC's current status; the super admin decides at approve time.
- Agent sales produce NO commission rows. Agent sales recaps aggregate `Purchase` documents by `attribution.agentId` (keeps the commission collection a pure liability ledger, per the requirement that agent totals are informational input for a manually computed performance fee).
- Reliability: the existing sweep (`/api/cron/sweep` + `/api/admin/sweep`) is extended with a reconcile pass — paid purchases missing expected commission rows (given their pcts and attribution) get them created. This addresses the legacy silent-failure gap (`console.error` only, no retry) which is unacceptable for real financial liabilities.
- Payout: manual only — `approve` then `mark-paid` with `paymentRef` (audited). No Flip auto-disbursement (the legacy auto path was simulator-only; excluded from scope).
- Cancellation: manual by super admin with reason (audited). If a purchase is refunded, unpaid related commissions are cancelled by the same admin flow.

### Legacy affiliate retirement

- Hook call removed from `fulfillPaidPurchase`.
- Deleted: `/dashboard/affiliate`, `/admin/affiliates*` pages, `/api/affiliate/*`, `/api/admin/affiliates/*`, `AffiliateService`, `AffiliateCommission` model file, sidebar entries. A small `ReferralService` keeps the two still-needed primitives (code generation, role-filtered code resolution).
- The `affiliate_commission` collection stays in MongoDB untouched for audit history.
- `FlipDisbursement` adapter and `sim_flip_disbursement` remain unused but intact (Phase 2 candidate for commission payouts).

## 8. Financial reporting

### 8.1 financialReport v2 (`ReportsService`)

- Revenue (packages): `gross` (incl. PPN), `ppn`, `nett` (excl. PPN), with per-type breakdown — summed from purchase tax snapshots, with back-out fallback for legacy paid purchases lacking snapshots.
- Revenue (invoices): unchanged (subtotal is already net-of-tax).
- Taxes: `ppnFromPackages` (new) + existing `ppnCollected` (invoices) + `pphWithheld`.
- Liabilities → commissions: breakdown per party (`developer` vs `head_coordinator`) with count, total amount, and per-pct detail rows; total. Range filter on `paidAt` (paid) consistent with current behavior; pending exposure section includes `pending`+`approved` commissions.
- `companyNet = packages.nett + invoices.subtotal − commissions.paid.total`.
- The `FinancialReport` type is exported from the service and imported by the page and CSV writer (removes the current 3-way duplication).
- CSV export and `/admin/reports/financial` UI updated to match.

### 8.2 New sales report (agent performance input)

- `ReportsService.salesReport(from, to, scope)`: paid purchases grouped by `attribution.agentId` (joined with agent + coordinator names): transaction count, gross, nett. Unattributed purchases group under a single "Unattributed" row.
- Surfaces: `/admin/reports/sales` (+ CSV) for super admin; scoped variants embedded in the coordinator area (per own agents) and agent area (own only).

## 9. Role-specific surfaces

- **Customer Service** → lands `/admin/kyc`; sidebar: Review KYC, Pembelian, Pengguna (read-only list/detail). Reuses the existing `/admin/kyc` and `/admin/purchases` pages as-is (guards widened to `kyc.review` / `purchases.review`; the services already record the acting reviewer generically for audit).
- **Head Coordinator** → `/team`: overview (KPIs), agent list (own), clients under those agents, sales recap per agent, own commission ledger (read-only). All queries scoped server-side by `headCoordinatorId`.
- **Agent** → `/sales`: own clients, own sales recap, own referral link/code. Scoped by `referredBy = agent`.
- **Super Admin** → everything current, plus `/admin/commissions` (ledger with approve / mark-paid / cancel) and `/admin/roles`.

### Role management (`/admin/roles`)

- Staff list (agent / head_coordinator / customer_service / super_admin) with role filter.
- Create staff accounts (CS, coordinator): fullName/email/phone → generated temp password delivered by email (existing UserAdminService pattern), status `active` immediately, coordinators get a referral code.
- Change role with guardrails: last-super-admin lockout protection; promoting to `agent` requires selecting a coordinator; audit `role.change` (actor, target, from → to).
- Transfer agent between coordinators (`agent.transfer`, audited). Historical purchase attributions unchanged (snapshot semantics); future purchases follow the new coordinator.

## 10. Migration & rollout

1. `scripts/migrate-roles.mjs` — `role: "admin"` → `"super_admin"` (idempotent); seed script updated.
2. `scripts/backfill-purchase-taxes.mjs` — write tax snapshots to historical paid purchases (idempotent).
3. No attribution backfill (legacy clients have no agent data by definition).
4. Feature branch off clean `dev` @ `7040bd0`. No deploy — stops at branch/dev per standing rule; deploy only on explicit request.

## 11. Edge cases

- Suspended agent: referral code rejected for NEW registrations; existing clients keep attribution and continue producing HC commissions.
- Voucher discounts: commission base is nett of the post-voucher amount; a 100% voucher yields zero-amount → no rows.
- Package pct edited between checkout and paid: paid-time pct applies (documented, same as legacy).
- Legacy `referredBy` pointing at a non-agent user: resolves to no attribution, developer-only commission.
- JWT role staleness ≤ 30 s tolerated for UI; SSR guards and API mutations check live DB.
- Duplicate webhook / re-approve: DB-level idempotency (unique indexes), never flow-level only.

## 12. Verification

- `npx tsc --noEmit` + `npm run build` green.
- Manual E2E on dev server: create coordinator via `/admin/roles` → register agent via `/register/agent` with coordinator code → register client via `/register` with agent code → purchase → manual payment approve → assert: purchase has attribution + taxes; exactly 2 commission rows with correct nett-based amounts; sales report shows the agent; financial report shows gross/PPN/nett + commission breakdown.
- Negative: invalid/missing referral codes on both forms (explicit field errors); CS account can open KYC/purchases but gets 403/redirect on financial reports, config, roles; coordinator sees only own agents' data; last-super-admin demotion blocked.

## 13. Out of scope (next phases)

- Ticket support + live chat for CS (permission slot `tickets.handle` reserved).
- Real Flip disbursement payouts for commissions.
- Any MT5 functionality (explicitly forbidden).
