# Project Overview — govista

## Identity

- **Product name:** govista
- **Company:** PT Vistamaju Penasihat Berjangka
- **Industry:** Perdagangan Berjangka / CFDs Advisory (Bappebti / OJK regulated)
- **Doc:** `docs/requirements/Vistamaju_Requirements_v1.xlsx`

govista is the **client portal** for Vistamaju's CFD advisory services. End-clients register, complete KYC and a risk-profile questionnaire, then subscribe to advisory packages (education, trading signal, EA/algo). Admin staff manage users, KYC, products, and system configuration through the same web app.

## Who uses it (Phase 1)

| Role | What they do |
|---|---|
| **user** | Register → questionnaire → activate via email → onboarding KYC → buy products → access content |
| **admin** | Validate KYC, manage users, manage product catalog, manage questionnaire, configure system, view reports |

Future roles reserved in schema (not implemented Phase 1): `analyst` (input signal), `finance` (approve invoice).

## Phase 1 scope (build now)

Use case priority is **monetization onboarding**:

1. Public registration with agreement acceptance
2. Risk-profile questionnaire (admin-managed CRUD; placeholder questions seeded)
3. Email activation
4. First-login KYC onboarding (KTP + selfie + complete profile fields)
5. Admin KYC review (approve / reject with reason)
6. Product catalog browse + purchase via Flip (simulator)
7. Subscription activation post-payment
8. Admin: user management, product CRUD, questionnaire CRUD, system config, reports (money, user)

## Out of scope (Phase 1)

These show up in the requirements xlsx but are deferred. Schema may reserve fields, but no UI/logic.

- Mobile apps (iOS, Android)
- Signal trading distribution + content lock
- Live-trade calendar + reminders + Zoom links
- E-Signature Privy real integration + e-meterai (only **stub simulator** in Phase 1)
- Performance-fee invoicing (Excel parse, tax calc, PDF gen, approval workflow)
- Affiliate / referral program
- IB link management
- Verihubs auto-KYC
- Voucher / promo code
- Push notifications (FCM)
- Login social (Google) — schema-ready, but only email/password Phase 1

## Business rules captured from the PRD

These came from the "Open Questions" sheet, locked-in answers:

- **KYC docs required:** KTP only (selfie added by Wisnu's instruction). Other docs are not required.
- **KYC must be completed and approved before purchasing any product.**
- **Questionnaire:** ~20 questions, 4 categories: trading experience, work background + financials, acceptable risk, plus mandatory disclosures. Admin-configurable.
- **Login:** email + password Phase 1; Google login schema-ready for Phase 2.
- **Payment methods (when real PSP lands):** QRIS + Virtual Account.
- **PSP choice:** Flip (Wisnu's choice; Phase 1 simulator).
- **Compliance:** KYC and agreements have been reviewed by Bappebti/OJK compliance team.
- **High watermark on performance fee:** 30% threshold; after profit reaches 100%, addendum at 50% — Phase 3 concern.
- **IB pialang link:** 3 partners, link varies per product, only visible after first paid service — Phase 2 concern.

## Glossary

- **Bappebti** — Badan Pengawas Perdagangan Berjangka Komoditi. The Indonesian regulator for futures/CFD.
- **CFD** — Contract for Difference. Derivative trading instrument.
- **EA** — Expert Advisor. Automated trading algorithm.
- **High watermark** — Performance-fee accounting concept; fee applies only on new profit highs.
- **IB** — Introducing Broker. Vistamaju funnels clients to partner pialang via IB referral links.
- **KYC** — Know Your Customer. Identity verification.
- **PJ** — Penanggung Jawab. (Used in Tanur app, not govista; do not confuse.)
- **PSP** — Payment Service Provider. Flip is the chosen PSP.
- **Pialang** — Broker.
- **Risk profile** — Conservative / Moderate / Aggressive client classification driven by questionnaire score.
