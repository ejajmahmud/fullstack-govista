# Roadmap

## Phase 1 — Onboarding & monetization (current scope)

Goal: a brand-new user can register, complete KYC, get approved, browse packages, buy via Flip simulator, and see their subscription active.

### Modules in scope

- [ ] Project bootstrap: Next.js Pages Router + TS + Tailwind + shadcn init
- [ ] DB connection (MongoDB shared cluster, db `govista`) + base repo classes
- [ ] NextAuth Credentials provider + status machine + guards
- [ ] Public registration + agreement acceptance
- [ ] Risk-profile questionnaire (admin CRUD + submit + scoring)
- [ ] Email activation (Nodemailer + Gmail SMTP)
- [ ] Onboarding (KYC upload: KTP + selfie; profile completion)
- [ ] Admin KYC review screen + approve/reject + audit log
- [ ] Product catalog + admin CRUD + image upload
- [ ] Purchase flow + Flip simulator + webhook + subscription activation
- [ ] WhatsApp notifications via Fonnte (best-effort)
- [ ] Admin dashboard: overview, users, KYC, products, questionnaire, config, money report, user report
- [ ] Privy adapter shape + simulator (full e-sig flow stubbed for Phase 2)

### Phase 1 success criteria

- All Phase-1 user-flow steps (register → KYC approved → purchase → subscription) work end-to-end with simulators on a fresh dev install.
- Admin can review KYC, manage products & questionnaire, run reports.
- All status transitions are tested via integration tests (or at least manual QA scripted).

## Phase 2 — Real integrations + signal trading

- [ ] Privy real adapter + e-meterai (REQ-021..024)
- [ ] Flip real adapter + production credentials (REQ-016..019)
- [ ] Google login provider (REQ-001 follow-up)
- [ ] Reset password flow (REQ-003)
- [ ] Signal trading distribution (web-only; mobile later) (REQ-025..028)
  - signal CRUD by analyst/admin
  - signal viewer for subscribed users
  - WA + email notif on new signal
- [ ] Live-trade calendar (REQ-029..031) — Zoom link is plain text, no Zoom API
- [ ] Voucher / promo code (REQ-020) — bare-minimum in checkout
- [ ] Notification preferences (REQ-043)

## Phase 3 — Performance fee & invoicing

- [ ] Excel report upload + parser (REQ-032..033)
- [ ] Performance fee calculator with high-watermark logic (REQ-034)
- [ ] Tax calculator (PPN, PPh) admin-configurable (REQ-035)
- [ ] Invoice PDF generator + nomor sequential (REQ-036)
- [ ] Approval workflow (REQ-037)
- [ ] Invoice distribution: email + WA + in-app (REQ-038)
- [ ] Invoice payment via Flip (REQ-039)

## Phase 4 — Polish, mobile, distribution

- [ ] Mobile apps (iOS + Android) — same backend, native UI
- [ ] FCM push notifications
- [ ] Content lock for signal screens (mobile only)
- [ ] App Store + Play Store accounts and submission
- [ ] Production deploy + observability (logs, error tracking)

## Phase 5 — Affiliate, IB, advanced

- [ ] Affiliate / referral program (REQ-049..050)
- [ ] IB link management + tracking (REQ-051..054)
- [ ] Verihubs auto-KYC (REQ-008)
- [ ] Notification preferences (REQ-043) full
- [ ] Subscription upgrade / downgrade with prorate (REQ-015)

## Cross-cutting backlog

- Observability: structured logging, error tracking (Sentry?), perf metrics
- Testing: unit (Jest), integration (Playwright?)
- CI/CD pipeline
- Backup runbook for storage/ + MongoDB
- Compliance audit log export
