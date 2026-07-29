# Simulators — Privy & Flip

Phase 1 ships with in-process simulators for Privy and Flip so the full happy path (register → KYC → buy → activate subscription) runs end-to-end without external accounts.

## Design principles

1. **Same interface as real.** `PrivySimulator implements PrivyClient`, `FlipSimulator implements FlipClient`. Calling code doesn't know which is wired in.
2. **Switchable via env.** `PRIVY_MODE`, `FLIP_MODE` ∈ `{ simulator, real }`. Default Phase 1: `simulator`.
3. **Same payload shape.** Webhook bodies sent by simulator match the real provider's shape so the same handler works after switch.
4. **Visible from admin dashboard.** Simulator state (created bills, pending docs) is browseable and triggerable from `/admin/simulators`. Disabled when mode is `real`.
5. **Persistent state.** Simulator state lives in MongoDB collections (`sim_flip_bill`, `sim_privy_doc`) — survives restart, queryable, audit-friendly.

## Flip simulator

### Create bill — `FlipSimulator.createBill()`

```ts
// input: { amount, externalId, callbackUrl, successRedirect }
// effects:
// 1. generate billId = `SIMFLIP-<ulid>`
// 2. compute paymentUrl = `${PUBLIC_BASE_URL}/sim/flip/${billId}`
// 3. insert sim_flip_bill row { billId, externalId, amount, status='pending',
//    callbackUrl, createdAt, expiresAt = now + 24h }
// 4. return { billId, paymentUrl, expiresAt }
```

### Hosted page — `pages/sim/flip/[billId].tsx`

Renders a fake VA / QRIS payment page. Public URL (no auth — same as real Flip's hosted page).

Layout:
- Bill summary (amount, billId, externalId, expiresAt countdown).
- Three buttons:
  - **Simulate paid** (primary) — POSTs to `/api/sim/flip/[billId]/paid` which then triggers the real webhook handler.
  - **Simulate failed** — `/api/sim/flip/[billId]/failed`.
  - **Simulate expired** — `/api/sim/flip/[billId]/expired`.
- Helper text: "Simulator mode. Real Flip integration replaces this page."

### Webhook delivery — server-internal

When user clicks "Simulate paid":

1. `POST /api/sim/flip/[billId]/paid`
2. Handler updates `sim_flip_bill.status='paid'`, `paidAt=now`.
3. Constructs Flip-shaped webhook payload:
   ```json
   {
     "id": "<billId>",
     "bill_link_id": "<billId>",
     "bill_title": "<externalId>",
     "amount": <amount>,
     "status": "SUCCESSFUL",
     "sender_name": "Simulator",
     "created_at": "...",
     "paid_at": "..."
   }
   ```
4. Signs body with HMAC-SHA256(`FLIP_SIM_SECRET`).
5. Server-side `fetch` to `${PUBLIC_BASE_URL}/api/webhooks/flip` with `x-sim-signature` header.
6. Webhook handler verifies signature → idempotently transitions purchase → creates subscription → enqueues notifs.
7. Hosted page redirects user to `${callbackUrl.successRedirect}?purchase=<purchaseNo>` after webhook ack returns 200.

Failure modes (`/failed`, `/expired`) follow the same loopback pattern with appropriate status.

### Real-mode switch

When `FLIP_MODE=real`:
- `lib/flip/index.ts` exports `FlipReal` instance.
- `/sim/flip/*` routes return 404.
- Real Flip dashboard handles bill creation; webhooks come from real Flip with their signature; `verifyWebhookSignature` switches verification logic.

## Privy simulator

### Submit document — `PrivySimulator.submitDocumentForSigning()`

```ts
// input: { templateName, variables, signers: [{ email, name }] }
// effects:
// 1. render PDF locally from template (pdfkit or html-pdf-node) using variables
// 2. save PDF to storage/sim/privy/<docId>.pdf
// 3. generate docId = `SIMPRIVY-<ulid>`
// 4. signingUrl = `${PUBLIC_BASE_URL}/sim/privy/${docId}`
// 5. insert sim_privy_doc { docId, status='sent', signers, fileKey, callbackUrl }
// 6. return { docId, signingUrl }
```

### Hosted page — `pages/sim/privy/[docId].tsx`

Public URL. Renders:

- Embedded PDF preview (iframe).
- Signer list with status pills.
- "Sign now" button per signer (token-gated by query param so each signer only signs themselves).
- After all signers signed, sim doc status flips to `'signed'`, e-meterai is fake-stamped (overlay PNG composited onto PDF), and a webhook is delivered to the configured callback URL.

### Real-mode switch

Phase 2 work — replace `PrivySimulator` with `PrivyReal` (REST calls to `privy.id` API). Hosted page routes return 404. Webhooks come from real Privy.

## Why a hosted page instead of fully synthetic

Could the simulator just call the webhook immediately on `createBill` return? Yes, but:

- The real flow requires user interaction (open hosted page → confirm payment).
- A hosted page exposes UI and timing realism, surfacing race conditions early.
- Manual QA can pause, inspect, and click — useful for testing edge cases like "what if user closes the tab".

## Admin observability

`/admin/simulators` (visible only when at least one mode is `simulator`):

- Tab "Flip bills": list `sim_flip_bill` rows; for each pending bill, action buttons mirror the hosted page (paid / failed / expired).
- Tab "Privy docs": list `sim_privy_doc`; force-sign action.

This makes the simulator usable for admin demos without needing to be the buyer.

## Idempotency + retries

Both webhooks (`/api/webhooks/flip`, `/api/webhooks/privy`) MUST be idempotent on terminal states. Simulator delivers webhook once but real providers can retry — write the handler accordingly. Test cases:

- Same `billId` paid → second `paid` webhook returns 200, no duplicate subscription.
- `paid` then `failed` (out-of-order) → second one rejected; alert in audit log.
