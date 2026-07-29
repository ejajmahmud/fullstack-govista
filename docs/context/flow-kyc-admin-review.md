# Flow — KYC Admin Review

## Preconditions

- Reviewer is logged in with `role === 'admin'` and `status === 'active'`.

## Admin queue

**Screen:** `/admin/kyc`

Lists users with `status === 'pending_kyc_review'`, sorted oldest-first (`user.kycSubmittedAt` asc). Each row shows:

- Full name, email, phone, kycSubmittedAt
- Document chips (KTP, selfie) — click to preview
- Action: "Review"

## Review screen — `/admin/kyc/[userId]`

Side-by-side layout:

- **Left:** user profile summary (name, dob, address, occupation, income, NPWP if any), risk profile category and score, registration date.
- **Right:** document viewer — shows the latest non-superseded `kyc_document` per type. Image inline, PDF in iframe. Show file metadata (mime, size, uploadedAt).

Action buttons:

- **Approve** → opens confirm dialog → `POST /api/admin/kyc/[userId]/review` with `{ decision: 'approve' }`.
- **Reject** → opens dialog requiring `rejectionReason` (textarea, min 20 chars) → same endpoint with `{ decision: 'reject', rejectionReason }`.

## API — `POST /api/admin/kyc/[userId]/review`

```ts
// body: { decision: 'approve' | 'reject', rejectionReason?: string }
// guards: withAuth, withRole('admin'), withStatus('active')
// effects:
// 1. lookup user, assert status === 'pending_kyc_review'
// 2. update non-superseded kyc_document rows for this user:
//    decision='approve' → status='approved'
//    decision='reject'  → status='rejected'
// 3. user fields:
//    user.kycReviewedAt = now
//    user.kycReviewedBy = adminId
//    decision='approve' → user.status='active', clear rejectionReason
//    decision='reject'  → user.status='kyc_rejected', user.kycRejectionReason=<reason>
// 4. notification:
//    approve → email 'kyc_approved' + WA
//    reject  → email 'kyc_rejected' + WA  (include rejectionReason)
// 5. audit_log:
//    { actorId: adminId, action: 'kyc.approve' | 'kyc.reject',
//      targetType: 'user', targetId: userId, meta: { rejectionReason? } }
// 6. return { ok: true }
```

## Re-submission flow

When `user.status === 'kyc_rejected'`:

- User logs in → `nextRoute()` returns `/onboarding`
- `/onboarding` shows red banner: *"KYC ditolak: <rejectionReason>. Silakan unggah ulang dokumen yang diminta."*
- Profile fields are pre-filled (read from user doc).
- KYC upload step is required again.
- On submit, `POST /api/kyc/upload`:
  - prior `kyc_document` rows with status='rejected' for these doctypes are kept (audit trail) — NOT marked superseded
  - new uploads inserted with `status='pending_review'`
  - user.status → `pending_kyc_review`
  - user.kycRejectionReason cleared

## Audit & traceability

- Every approve/reject creates an `audit_log` entry attributing the decision to a specific admin, timestamped.
- Old `kyc_document` rows are never deleted — they're marked `superseded` (when user re-uploads before review) or kept as `approved`/`rejected` (after review). This satisfies Bappebti/OJK audit requirements.
- The `notification_log` collection captures every email/WA sent to the user about KYC status, with success/failure.

## Edge cases

- **Admin opens an already-reviewed user**: status no longer `pending_kyc_review`; UI shows banner *"KYC sudah direview oleh <admin> pada <timestamp>"* and disables action buttons.
- **Two admins review concurrently**: API guard `assert status === 'pending_kyc_review'` rejects the second one with 409 Conflict; UI surfaces "Sudah direview oleh admin lain, refresh".
- **User uploads new files while admin is reviewing**: handled by supersede logic in `POST /api/kyc/upload` — but to avoid this race, the user's `/onboarding` route is gated to `pending_onboarding` and `kyc_rejected` only; users with `pending_kyc_review` cannot reach the upload form.
