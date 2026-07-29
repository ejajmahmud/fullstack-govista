# docs/context — govista

Authoritative project context. Read this folder before making any decisions on this project.

## Index

| File | Topic |
|---|---|
| [project-overview.md](project-overview.md) | What is govista, who uses it, business context, scope |
| [stack-and-architecture.md](stack-and-architecture.md) | Tech stack, folder layout, runtime, conventions |
| [user-status-machine.md](user-status-machine.md) | Status enum + allowed transitions + screen routing |
| [flow-registration-onboarding.md](flow-registration-onboarding.md) | Register → questionnaire → activation email → first-login KYC onboarding |
| [flow-product-purchase.md](flow-product-purchase.md) | Catalog → checkout → Flip → subscription activation |
| [flow-kyc-admin-review.md](flow-kyc-admin-review.md) | KYC submission → admin review → approve/reject |
| [data-model-mongodb.md](data-model-mongodb.md) | MongoDB collections, indexes, relations |
| [integrations.md](integrations.md) | SMTP, Fonnte WA, Privy, Flip — config and env vars |
| [simulators-privy-flip.md](simulators-privy-flip.md) | How Privy and Flip simulators work + how to flip real/sim |
| [admin-dashboard.md](admin-dashboard.md) | Admin modules: KYC review, user mgmt, product CRUD, questionnaire CRUD, configs, reports |
| [branding-and-design.md](branding-and-design.md) | Wordmark, ocean-blue palette, Tailwind + shadcn theme overrides, typography |
| [decisions.md](decisions.md) | ADR-style record of significant architectural choices |
| [roadmap.md](roadmap.md) | Current phase scope + future phases (signal, invoice, e-sig real, mobile) |
| [requirements-source.md](requirements-source.md) | Source of truth: original Vistamaju_Requirements_v1.xlsx |
| [build-status.md](build-status.md) | **READ FIRST when resuming.** What's done vs pending per milestone. |

## Source artifacts

- `docs/requirements/Vistamaju_Requirements_v1.xlsx` — original PRD from product owner

## Hard constraints (do not violate without product-owner approval)

1. **Phase 1 scope is web only.** Mobile-flagged requirements are deferred.
2. **MongoDB cluster is shared with retupay**, but the database name is **`govista`** (separate logical DB).
3. **Files (KYC docs) are stored on the local filesystem under the repo** — no S3 in Phase 1.
4. **Privy and Flip integrations are stubbed via in-process simulators** in Phase 1. Real adapters land in Phase 2.
5. **Firebase, Zoom, signal trading, invoice & performance fee, e-meterai, affiliasi, IB link** are explicitly out of scope for Phase 1 — only data-model headroom is reserved.
6. **User cannot log in until activation email link is clicked**, but they CAN authenticate enough to fill the questionnaire after registration. See `user-status-machine.md` for the exact gating.
