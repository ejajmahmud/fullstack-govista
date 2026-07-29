# Requirements Source

## Source of truth

`docs/requirements/Vistamaju_Requirements_v1.xlsx` — the original PRD from product owner. Status: **DRAFT** at time of writing. 6 sheets:

1. **Cover** — project metadata.
2. **Requirements** — 54 REQ-IDs grouped by 11 modules.
3. **Database Schema** — relational schema (we adapt to Mongo, see `data-model-mongodb.md`).
4. **Integrations** — third-party services list.
5. **Timeline** — 5 phases, deliverables.
6. **Open Questions** — 29 questions; some answered, some pending.

## Decisions extracted from the xlsx

These came from the **Open Questions** sheet — answers from product owner that locked our scope. Cross-referenced with Wisnu's verbal instructions.

| Q# | Topic | Answer (binding) |
|---|---|---|
| 1 | Login | Email/password + Google. Phase 1: email/password only. |
| 2 | KYC docs | KTP only. Wisnu added: + selfie. Final: KTP + selfie. |
| 3 | KYC timing | Must complete & be approved before purchasing. |
| 4 | Questionnaire | ~20 questions. Categories: trading experience, work background + financials, risk preference, mandatory disclosures. Admin-configurable. |
| 5 | Risk score thresholds | Not yet answered → admin sets via System Config. |
| 6 | Initial packages | Not yet answered → admin populates Product CRUD post-launch. |
| 7 | PSP | Midtrans / Xendit / DOKU / Flip. Wisnu chose **Flip**. |
| 8 | Payment methods | QRIS + VA. |
| 9 | E-Sig agreements | Risk disclosure, service agreement. Phase 2. |
| 10 | E-Sig signer | Director. Phase 2 detail. |
| 11 | E-meterai | Yes, all agreements need it. Phase 2. |
| 12 | Signal format | Instrument, Entry, SL, TP, Risk, Notes, Disclaimer. Phase 2. |
| 13 | Signal mutability | Editable after send. Phase 2. |
| 14 | Performance fee | High watermark 30%; addendum 50% above 100% profit. Phase 3. |
| 15 | Tax scheme | Not yet answered. Phase 3 — confirm with tax consultant. |
| 16 | Performance fee payment | Via system, VA with 24h window after admin inputs invoice value. Phase 3. |
| 17 | Algo report format | Excel with columns: account name, account number, balance. Phase 3. |
| 18 | Invoice approval | Yes, master-admin approval required. Phase 3. |
| 19 | Live-trade platform | Zoom / Google Meet. Phase 2. |
| 20 | Live-trade frequency | 1–2× per week. Phase 2. |
| 21 | WA sender number | TBA. Wisnu will provide Fonnte API key. |
| 22, 23 | App Store accounts | Both not yet acquired. Phase 4 concern. |
| 24 | Affiliate commission | Per-product variable. Phase 5. |
| 25 | Compliance | KYC + agreement reviewed by Bappebti/OJK compliance. |
| 26, 27 | IB pialang | 3 brokers, link varies per product. Phase 5. |
| 28 | IB cross-check | Brokers provide dashboard / API. Phase 5. |
| 29 | IB visibility | Show after first paid service. Phase 5. |

## Wisnu's verbal instructions (delta from xlsx)

These came from the chat thread initiating the project, not the xlsx:

- **No Firebase** in Phase 1 (overrides REQ-041 push notif).
- **No Zoom integration** in Phase 1 (overrides REQ-031 link integration).
- **No S3** anywhere — local file storage only.
- **Flip and Privy: simulator first** — adapter shape ready, simulator implementation only Phase 1.
- **Phase 1 web only** (overrides Mobile-flagged requirements).
- **Roles: admin + user** Phase 1 (analyst/finance reserved in schema).
- **Same MongoDB cluster as retupay**, db name `govista`.
- **Pages Router**, not App Router.
- **Class-based code style** preferred (auto-memory rule).
- **Questionnaire seeded with random/placeholder questions Phase 1**, admin reconfigures from Admin Dashboard.

## Mapping REQ-IDs to docs

| REQ-IDs | Where covered |
|---|---|
| REQ-001..004 | `flow-registration-onboarding.md`, `user-status-machine.md` |
| REQ-005..008 | `flow-kyc-admin-review.md`, `flow-registration-onboarding.md` (onboarding step) |
| REQ-009..011 | `flow-registration-onboarding.md` (questionnaire), `admin-dashboard.md` (questionnaire CRUD) |
| REQ-012..015 | `flow-product-purchase.md`, `admin-dashboard.md` (products) |
| REQ-016..019 | `flow-product-purchase.md`, `simulators-privy-flip.md`, `integrations.md` |
| REQ-020 | Deferred Phase 2 |
| REQ-021..024 | `simulators-privy-flip.md` (Phase 1 stub), `roadmap.md` (Phase 2) |
| REQ-025..028 | Deferred Phase 2 |
| REQ-029..031 | Deferred Phase 2 |
| REQ-032..039 | Deferred Phase 3 |
| REQ-040..043 | `integrations.md`, `flow-*.md` (notif side effects per flow) |
| REQ-044..048 | `admin-dashboard.md` |
| REQ-049..054 | Deferred Phase 5 |
