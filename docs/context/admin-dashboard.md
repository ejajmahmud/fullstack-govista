# Admin Dashboard

Modules and screens for the `admin` role. Mounted under `/admin/*`. All routes guarded by `withRole('admin')` and `withStatus('active')`.

## Layout

Sidebar with sections:

- Overview
- KYC Review
- Users
- Products
- Questionnaire
- Agreements
- System Config
- Reports
- Simulators (only shown if any mode is `simulator`)

## Overview — `/admin`

Top-row KPI cards (this month):
- Total users
- New registrations
- KYC pending review
- Revenue
- Active subscriptions

Charts:
- New users per day (bar, last 30 days)
- Revenue per day (line, last 30 days)
- KYC throughput (approved vs rejected, last 30 days)

Quick links to "KYC Review" and recent purchases.

## KYC Review — `/admin/kyc`

See `flow-kyc-admin-review.md`. Two screens:
- Queue list (`/admin/kyc`) — filter by status, search by name/email.
- Detail (`/admin/kyc/[userId]`) — review and approve/reject.

## Users — `/admin/users`

Table:
- columns: name, email, phone, role, status, riskCategory, registeredAt, lastLoginAt
- search by name/email/phone
- filter by status, role
- row action: "Detail"

Detail (`/admin/users/[id]`):
- Profile info, status, risk profile result.
- Tabs:
  - **Activity** — login history, status transitions (from `audit_log`).
  - **Subscriptions** — list all.
  - **Purchases** — list all (with re-trigger payment for stuck pending).
  - **KYC documents** — full history (incl. superseded/rejected).
  - **Notifications** — `notification_log` filtered by user.
- Actions:
  - Suspend / Reinstate (only `active ↔ suspended`).
  - Resend activation email (only when `pending_activation`).
  - Reset password — sends a reset link (Phase 1 simple, no PIN flow).

## Products — `/admin/products`

CRUD for `service_package`.

List view: table with name, type, price, durationDays, isActive, updatedAt. "New product" button.

Form (`/admin/products/new` and `/admin/products/[id]`):
- Name, type (select), description (markdown editor), price, durationDays, performanceFeePct (only for type=ea), features (string array), isActive toggle, image upload (saved to `storage/product/`).

Delete is **soft** — set `isActive=false`. Active subscriptions referencing the product are not affected.

## Questionnaire — `/admin/questionnaire`

CRUD for `questionnaire_question` + scoring config.

Two tabs:

### Questions

Table sorted by `order`. Drag-handle to reorder (POST batch update).

Question editor:
- order (auto)
- category (select)
- questionText
- inputType (select: single_choice / multi_choice / numeric / text)
- options (only when input is choice-based) — `[{ label, value, score }]` editor
- required toggle
- isActive toggle

### Scoring config

Edits `system_config` key `risk_score.thresholds`. Two number inputs (moderate, aggressive). Validation: `moderate < aggressive`.

Phase 1 ships with **placeholder seed questions** so the flow works end-to-end. Admin replaces them post-launch. Suggested seed (4 categories, 5 each, 20 total) committed in `scripts/seed-questionnaire.ts`.

## Agreements — `/admin/agreements`

CRUD for `agreement`. Only one is `isActive=true` at a time. Editing creates a new version (immutable history). Registration form always loads the active version.

## System Config — `/admin/config`

Generic key-value editor with typed forms for known keys:

- `risk_score.thresholds`
- `flip.payment_window_hours`
- `agreement.active_version` (auto-set by Agreements module; here for visibility)
- (Phase 2+) `performance_fee.default_pct`, `tax.ppn_rate`, etc.

Custom keys can be added but render generic JSON editor.

## Reports — `/admin/reports`

Phase 1 reports:

### Money report — `/admin/reports/money`

- Filter: date range (default current month).
- Summary cards: gross revenue, paid count, pending count.
- Table: paid purchases (purchaseNo, date, user, package, amount, paidAt).
- Export CSV / Excel.

### User report — `/admin/reports/users`

- Filter: date range, status, riskCategory.
- Summary cards: total users, by status, by riskCategory.
- Table: users matching filter (full profile fields).
- Export CSV / Excel.

## Simulators — `/admin/simulators` (conditional)

Visible when `PRIVY_MODE=simulator` or `FLIP_MODE=simulator`.

- Tab **Flip bills**: list `sim_flip_bill` rows. Actions per row: simulate paid / failed / expired (only on `pending`).
- Tab **Privy docs**: list `sim_privy_doc` rows. Actions: force sign / force expire (only on `sent`).

This makes simulator state inspectable and triggerable without going through user-side flows.

## Audit & access control

- Every admin write action calls `auditLog.record(...)`.
- The `audit_log` collection is admin-readable via `/admin/audit` (Phase 2).
- Admin cannot delete `kyc_document`, `purchase`, `subscription`, `audit_log`, or `notification_log` rows from the UI — only soft-state changes through documented APIs.
