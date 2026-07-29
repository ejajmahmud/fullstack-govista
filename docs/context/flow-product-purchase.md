# Flow — Product Purchase

User browses the catalog, picks a package, pays via Flip (simulator in Phase 1), and gets an active subscription.

## Preconditions

- User is logged in.
- `user.status === 'active'` (KYC approved). If not, the buy CTA on the catalog is disabled with a tooltip explaining why.

## Overview

```
[/dashboard/products]
  │
  ├─ pick package → /dashboard/products/[id]
  │                 click "Beli paket"
  │
  ├─→ POST /api/purchases/create
  │    creates purchase (status=pending) + Flip bill (sim)
  │    returns { paymentUrl }
  │
  ├─ redirect to paymentUrl
  │   (sim: mock VA / QRIS page hosted in our app)
  │   user clicks "Simulate paid"
  │
  ├─→ POST /api/webhooks/flip   (server-to-server)
  │    purchase.status=paid, paidAt=now
  │    create subscription (active, dates by package.durationDays)
  │    send email + WA "purchase_paid"
  │
  └─ user redirected to /dashboard/subscriptions?success=1
```

## Initiation — `POST /api/purchases/create`

```ts
// body: { packageId }
// guards: withAuth, withRole('user'), withStatus('active')
// effects:
// 1. lookup service_package by id, assert isActive
// 2. compute amount (price snapshot)
// 3. assert no other purchase for same user+package with status='pending' that's not expired
//    (block double-booking; if exists, return existing paymentUrl)
// 4. generate purchaseNo (PUR-YYMMDD-NNNNN)
// 5. insert purchase doc with status='pending', expiresAt = now + flip.payment_window_hours
// 6. call Flip adapter (sim or real) to create bill:
//    flip.createBill({ amount, purchaseNo, callbackUrl, successRedirect })
// 7. update purchase.flip = { mode, billId, paymentUrl, ... }
// 8. return { paymentUrl }
```

## Payment — Flip simulator hosted page

In simulator mode, `paymentUrl` points to `/sim/flip/[billId]` — a page rendered by our Next.js app that mocks Flip's hosted payment page. See `simulators-privy-flip.md` for details.

The page lets the user click:
- "Simulate paid" → triggers `POST /api/webhooks/flip` server-side (with sim signature)
- "Simulate failed" → triggers webhook with `status=failed`
- "Simulate expired" → expires the bill server-side

## Webhook — `POST /api/webhooks/flip`

```ts
// body: Flip-shaped payload (sim and real share the same shape)
//   { billId, status: 'paid'|'failed'|'expired', amountPaid, paidAt, signature }
// effects (idempotent on (billId, status)):
// 1. verify signature (sim: HMAC of body with FLIP_SIM_SECRET; real: per Flip docs)
// 2. lookup purchase by flip.billId
// 3. if already in terminal state, return 200 (idempotent ack)
// 4. on status=paid:
//    a. purchase.status='paid', paidAt=now
//    b. create subscription with startDate=now, endDate=now + durationDays
//    c. enqueue email 'purchase_paid' and WA notif (best-effort)
// 5. on status=failed: purchase.status='failed'
// 6. on status=expired: purchase.status='expired'
// 7. always return 200 to acknowledge
```

The webhook handler **does not check session** — it's authenticated by signature. `withAuth` is NOT applied here.

## Subscription lifecycle

- `subscription.status='active'` from creation until `endDate`.
- A nightly cron / API-route triggered by external scheduler sweeps `subscription` where `endDate < now AND status='active'` → set `status='expired'`. Phase 1: simple manual trigger via admin button or scheduled by Vercel cron later.
- No upgrade / downgrade Phase 1.
- No auto-renewal Phase 1.

## UX details

### Catalog (`/dashboard/products`)

- Grid of cards (image, name, price, durationDays, type badge).
- Filter by `type` (education / signal / ea / combo).
- Each card has "Lihat detail" → `/dashboard/products/[id]`.

### Detail page

- Hero: package image, name, price, "Beli paket" CTA.
- Body: markdown description, features list.
- "Beli paket" button:
  - Disabled with tooltip if `status !== 'active'`.
  - Opens confirmation modal showing total amount, then triggers `POST /api/purchases/create`.

### My subscriptions (`/dashboard/subscriptions`)

- Active subscriptions list with `endDate` countdown.
- Past subscriptions (expired/cancelled) collapsed below.

### My purchases (`/dashboard/purchases`)

- All purchase rows (status badge, amount, date).
- Pending purchases show "Lanjutkan pembayaran" button → re-opens paymentUrl.

## Error handling

| Failure | Behavior |
|---|---|
| Flip create bill fails | rollback purchase row (delete or mark `status='failed'`); return error to UI: "Gagal membuat tagihan, coba lagi." |
| Webhook arrives twice | idempotent on `(billId, terminal_status)` — second call returns 200 without effect |
| Webhook signature mismatch | return 401, log to audit_log |
| Subscription create fails after paid | DO NOT roll back the payment; admin alerted via audit log; manual reconciliation. (rare; surface in admin dashboard) |
