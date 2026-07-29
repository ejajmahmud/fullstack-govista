# Data Model — MongoDB (db: `govista`)

Cluster: **shared with retupay** (same connection string, different DB name).
Database name: **`govista`**.
ID strategy: ObjectId for primary keys; opaque ULID-style strings only for user-facing references (`invoiceNo`, `purchaseNo`, etc.) when needed in Phase 2+.

## Naming convention

- Collection names: snake_case singular (`user`, `kyc_document`, `service_package`, `purchase`, `questionnaire_question`, `system_config`).
- Foreign key fields: `<collection>Id` (`userId`, `packageId`, `purchaseId`).
- Timestamps: `createdAt`, `updatedAt`, `<verb>At` (e.g. `submittedAt`, `reviewedAt`).
- Status fields: lower_snake string enums (see `user-status-machine.md`).

## Collections (Phase 1)

### `user`

Identity + auth + status state.

```ts
{
  _id: ObjectId,
  email: string,                   // unique, lowercased
  passwordHash: string,            // bcrypt
  fullName: string,
  phone: string,                   // E.164 normalized
  role: 'user' | 'admin',
  status: UserStatus,              // see user-status-machine.md
  agreementAcceptedAt: Date,       // required at registration
  agreementVersion: string,        // pointer to agreements collection
  // questionnaire snapshot
  questionnaireSubmittedAt?: Date,
  riskScore?: number,
  riskCategory?: 'conservative' | 'moderate' | 'aggressive',
  // KYC summary (details in kyc_document)
  kycSubmittedAt?: Date,
  kycReviewedAt?: Date,
  kycReviewedBy?: ObjectId,        // user._id of the reviewing admin
  kycRejectionReason?: string,
  // future-proof, unused Phase 1
  referralCode?: string,           // unique sparse
  referredBy?: ObjectId,
  // system
  createdAt: Date,
  updatedAt: Date,
  lastLoginAt?: Date,
}
```

Indexes:
- `{ email: 1 }` unique
- `{ status: 1 }` (admin queues)
- `{ role: 1 }`
- `{ referralCode: 1 }` unique sparse

### `activation_token`

One-time token emailed for activation.

```ts
{
  _id: ObjectId,
  userId: ObjectId,
  tokenHash: string,               // sha256 of the random token; raw token only in email URL
  expiresAt: Date,
  consumedAt?: Date,
  createdAt: Date,
}
```

Indexes:
- `{ tokenHash: 1 }` unique
- `{ userId: 1, consumedAt: 1 }`
- `{ expiresAt: 1 }` TTL index (auto-cleanup)

### `agreement`

Versioned T&C content. Registration captures which version was accepted.

```ts
{
  _id: ObjectId,
  version: string,                 // e.g. "v1.0"
  title: string,
  body: string,                    // markdown
  isActive: boolean,
  createdAt: Date,
  createdBy: ObjectId,
}
```

Indexes:
- `{ version: 1 }` unique
- `{ isActive: 1 }`

### `questionnaire_question`

Admin-managed risk-profile questions. Phase 1 ships with placeholder seed; admin can edit.

```ts
{
  _id: ObjectId,
  order: number,
  category: 'trading_experience' | 'background_finance' | 'risk_appetite' | 'mandatory',
  questionText: string,
  inputType: 'single_choice' | 'multi_choice' | 'numeric' | 'text',
  options?: Array<{ label: string, value: string, score: number }>,
  required: boolean,
  isActive: boolean,
  createdAt: Date,
  updatedAt: Date,
}
```

Indexes:
- `{ isActive: 1, order: 1 }`

### `questionnaire_response`

User's submitted answers. One per submission (re-takes create new docs; we surface the latest in `user.riskScore`).

```ts
{
  _id: ObjectId,
  userId: ObjectId,
  answers: Array<{
    questionId: ObjectId,
    questionTextSnapshot: string,    // capture-at-submit, robust to question edits
    value: string | string[] | number,
    score: number,
  }>,
  totalScore: number,
  category: 'conservative' | 'moderate' | 'aggressive',
  submittedAt: Date,
}
```

Indexes:
- `{ userId: 1, submittedAt: -1 }`

### `kyc_document`

One row per uploaded file (KTP, selfie). User can re-upload after rejection — earlier rows kept for audit.

```ts
{
  _id: ObjectId,
  userId: ObjectId,
  docType: 'ktp' | 'selfie',
  fileKey: string,                 // relative path under storage/
  originalFilename: string,
  mimeType: string,
  sizeBytes: number,
  status: 'pending_review' | 'approved' | 'rejected' | 'superseded',
  reviewedBy?: ObjectId,
  reviewedAt?: Date,
  rejectionReason?: string,
  uploadedAt: Date,
}
```

Indexes:
- `{ userId: 1, docType: 1, status: 1 }`
- `{ status: 1, uploadedAt: 1 }` (admin queue)

### `service_package` (a.k.a. product)

Catalog of buyable advisory packages.

```ts
{
  _id: ObjectId,
  name: string,
  type: 'education' | 'signal' | 'ea' | 'combo',
  description: string,             // markdown
  imageKey?: string,               // local storage path
  price: number,                   // IDR, integer rupiah
  currency: 'IDR',
  durationDays: number,
  performanceFeePct?: number,      // for EA type — Phase 3 use, but stored
  features: string[],              // bullet list shown on detail page
  isActive: boolean,
  createdAt: Date,
  updatedAt: Date,
  createdBy: ObjectId,
}
```

Indexes:
- `{ isActive: 1, type: 1 }`
- `{ name: 1 }`

### `purchase`

A user buying a package. One purchase = one Flip bill. Successful payment activates a `subscription`.

```ts
{
  _id: ObjectId,
  purchaseNo: string,              // human-readable, e.g. "PUR-26050800001"
  userId: ObjectId,
  packageId: ObjectId,
  packageSnapshot: {               // capture-at-purchase
    name: string, type: string, price: number, durationDays: number,
  },
  amount: number,                  // IDR
  status: 'pending' | 'paid' | 'failed' | 'expired' | 'refunded',
  flip: {
    mode: 'simulator' | 'real',
    billId?: string,                // sim-generated or real Flip bill id
    paymentUrl?: string,
    bankCode?: string,
    paymentMethod?: 'va' | 'qris',
  },
  createdAt: Date,
  paidAt?: Date,
  expiresAt: Date,                 // payment window (e.g. +24h)
}
```

Indexes:
- `{ purchaseNo: 1 }` unique
- `{ userId: 1, createdAt: -1 }`
- `{ status: 1 }`
- `{ 'flip.billId': 1 }` sparse

### `subscription`

Active access to a package after purchase is paid. Phase 1 has no upgrade/downgrade.

```ts
{
  _id: ObjectId,
  userId: ObjectId,
  packageId: ObjectId,
  purchaseId: ObjectId,
  status: 'active' | 'expired' | 'cancelled',
  startDate: Date,
  endDate: Date,
  createdAt: Date,
}
```

Indexes:
- `{ userId: 1, status: 1 }`
- `{ endDate: 1, status: 1 }` (cron expiry sweep)

### `notification_log`

Outbound notifications (email + WA). Append-only. Used for resend & debugging.

```ts
{
  _id: ObjectId,
  userId?: ObjectId,
  channel: 'email' | 'whatsapp',
  topic: string,                   // 'activation' | 'kyc_approved' | 'kyc_rejected' | 'purchase_paid'
  to: string,                      // email address or phone
  subject?: string,
  body: string,
  status: 'queued' | 'sent' | 'failed',
  providerRef?: string,            // Fonnte message id, etc.
  error?: string,
  createdAt: Date,
  sentAt?: Date,
}
```

Indexes:
- `{ userId: 1, createdAt: -1 }`
- `{ status: 1, createdAt: 1 }`

### `system_config`

Key-value store for admin-tunable settings.

```ts
{
  _id: ObjectId,
  key: string,                     // e.g. 'risk_score.thresholds', 'flip.payment_window_hours'
  value: unknown,                  // typed by reader
  description?: string,
  updatedAt: Date,
  updatedBy: ObjectId,
}
```

Indexes:
- `{ key: 1 }` unique

Conventional keys (seed):
- `risk_score.thresholds`: `{ moderate: 30, aggressive: 60 }` — score < moderate → conservative; ≥ moderate and < aggressive → moderate; ≥ aggressive → aggressive
- `flip.payment_window_hours`: `24`
- `agreement.active_version`: `"v1.0"`

### `audit_log`

Admin actions on KYC and user mgmt. Append-only.

```ts
{
  _id: ObjectId,
  actorId: ObjectId,               // admin user._id
  action: string,                  // 'kyc.approve' | 'kyc.reject' | 'user.suspend' | ...
  targetType: 'user' | 'product' | 'questionnaire' | 'config' | 'agreement',
  targetId?: ObjectId,
  meta?: Record<string, unknown>,
  createdAt: Date,
}
```

Indexes:
- `{ actorId: 1, createdAt: -1 }`
- `{ targetType: 1, targetId: 1, createdAt: -1 }`

## Future-reserved (Phase 2+) — not created in Phase 1

Listed so we don't paint ourselves into a corner. Refer to source xlsx for full schema.

- `signal` — trading signal broadcasts
- `live_schedule` — live-trade calendar
- `agreement_signing` (renamed from xlsx `agreements`) — Privy signing record per purchase
- `trading_report` — Excel uploads from algo team
- `invoice` — performance-fee invoice
- `tax_config` — PPN / PPh rates
- `voucher` — promo codes
- `broker_link` / `ib_click_log` — IB partner links + tracking

## Decision log specific to data model

See `decisions.md` for ADRs. Highlights:

- ODM choice (mongoose vs native driver) — pending decision before first repo class.
- We **snapshot** mutable references in immutable rows (e.g. `packageSnapshot` on purchase, `questionTextSnapshot` on response, `agreementVersion` on user) to keep history readable after edits.
- `user.kycSubmittedAt`/etc. are denormalized rollups for fast query; `kyc_document` is the source of truth for individual file lifecycle.
