# Role Management, Commission Engine & Financial Reporting — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add super-admin-controlled role management (customer service, head coordinator, agent), a two-beneficiary commission engine (head coordinator + developer), a mandatory-referral agent registration path, and a gross/PPN/nett financial report — retiring the legacy affiliate system.

**Architecture:** Extend the existing NextAuth-JWT + Mongoose stack. Add a central in-code permission matrix (`PermissionMatrix`) consumed by one API guard (`AuthGuards.withPermission`) and one SSR guard (`PageGuards.requirePermission`). Commission rows are written at the single paid-purchase convergence point (`PurchaseService.fulfillPaidPurchase`) into a new `commission` collection, idempotent via a compound unique index. Data scoping (coordinator sees own agents' data) is enforced in API query builders from the session identity, never in the matrix.

**Tech Stack:** Next.js 15 Pages Router, TypeScript strict, Mongoose 8, NextAuth 4 (JWT), Tailwind, framer-motion, vitest (new).

**Source spec:** `docs/superpowers/specs/2026-07-24-role-management-commissions-design.md`

## Global Constraints

- Base branch: `dev` at `7040bd0` (spec committed on top at `4b70d40`). Work on a feature branch. **No deploy** — stop at branch/dev; deploy only on explicit user request.
- Code has **no comments**. UI copy is Bahasa Indonesia; identifiers, commit messages, and doc code are English.
- Client components/pages import enums/types from `@/lib/db/types`, never `@/lib/db/models` (keeps mongoose out of the client bundle).
- Class-based services (static methods), matching existing style.
- Every backend-fetching component shows a `<Skeleton>` while loading. UI follows the existing glass system (Card, Badge, Banner, ConfirmDialog + `useConfirm`, `react-hot-toast`). Responsive (no hardcoded pixel layouts).
- Roles: `USER_ROLES = ["user", "agent", "head_coordinator", "customer_service", "super_admin"]`. Existing `admin` is migrated to `super_admin`.
- PPN is **11% inclusive** in package price: `ppnAmount = Math.round(gross * 11 / 111)`, `nettAmount = gross - ppnAmount`. Billed amounts never change.
- Commission base = **nett** (post-voucher, post-PPN-backout). Developer = single global entity (percentage + report line, no login). Agents earn **no** commission row.
- Commit message trailer on every commit: `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`.
- Cheap per-task verification: `npx tsc --noEmit` (exit 0), `npm run test` for unit-tested tasks, `npm run build` only where a task says so.
- All commands assume CWD `/Users/rahmatjulizar/Documents/Wisnu/govista`.

## Amendments (2026-07-25, during execution)

Apply these deltas when implementing the affected tasks:

- **Client referral = agent OR head coordinator (still mandatory).** A client may enter an agent's code (→ under that agent) or a head coordinator's code (→ "direct" under that coordinator, agent column empty). Developer AND head coordinator commission apply to every purchase either way; there are no code-less clients.
  - Task 11: add `ReferralService.resolveActiveByRoles(code, roles: UserRole[]): Promise<{ userId; fullName; role } | null>`; add `kind: "client"` to `/api/referral/validate` resolving agent OR head_coordinator.
  - Task 12: resolve agent OR head_coordinator, `referredBy = that user`, reject if neither. Form copy: "Kode referral agent atau koordinator"; show "Anda akan terdaftar di bawah: {name} ({role label})".
- **Task 9 attribution:** if `referrer.role === "agent"` → `{ agentId, headCoordinatorId: agent.headCoordinatorId }`; if `referrer.role === "head_coordinator"` → `{ headCoordinatorId: referrer._id }` (no agentId).
- **Task 16 unchanged** (developer always when pct>0; HC when `attribution.headCoordinatorId` present) — already correct for direct clients.
- **User management UI (use ui-ux-pro-max + frontend-design skills):** HC `/team` has tabs Agent | Klien; Klien = clients under this HC's agents ∪ direct clients (`referredBy = this HC`), agent column shows agent name or "Direct / tanpa agent". Super admin `/admin/users` sees all. CS sees all users (already has `users.read.all`) + KYC + purchases. KYC detail (`/admin/kyc/[userId]`) shows the client's agent, or "Direct / tanpa agent" when `referredBy` is a head coordinator.
- **Task 21 scoping:** `/api/team/users` includes `referredBy ∈ [...agentIds, thisHcId]`; `/api/team/sales` and agents scope by `attribution.headCoordinatorId = session.user.id`, group by agentId with null → "Langsung (tanpa agent)".
- **Task 24:** the null-agent row is labeled "Direct / tanpa agent".

---

### Task 1: Test infrastructure (vitest)

**Files:**
- Modify: `package.json`
- Create: `tests/smoke.test.ts`

**Interfaces:**
- Consumes: —
- Produces: `npm run test` runs `vitest run`; `tests/*.test.ts` are picked up. Later unit-tested tasks (2, 3, 11, 16) rely on this.

- [ ] **Step 1: Install vitest as a dev dependency**

Run: `npm i -D vitest`
Expected: `vitest` appears under `devDependencies` in `package.json`; exit 0.

- [ ] **Step 2: Add the `test` script**

In `package.json`, inside `"scripts"`, add a `"test"` entry alongside the existing scripts:

```json
    "test": "vitest run",
```

- [ ] **Step 3: Create `vitest.config.ts` with the `@` path alias**

Unit tests import modules that use the `@/…` alias (e.g. `@/lib/db/types`); vitest does not read `tsconfig` paths by default, so declare the alias explicitly. Create `vitest.config.ts` at the repo root:

```ts
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
```

- [ ] **Step 4: Write a smoke test**

Create `tests/smoke.test.ts`:

```ts
import { describe, expect, it } from "vitest";

describe("smoke", () => {
  it("runs the test runner", () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 5: Run the smoke test**

Run: `npm run test`
Expected: PASS — 1 test file, 1 test passed.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json vitest.config.ts tests/smoke.test.ts && git commit -m "Add vitest test infrastructure

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 2: Role enum expansion + permission matrix

**Files:**
- Modify: `lib/db/types.ts`
- Modify: `lib/db/models/User.ts`
- Create: `lib/auth/permissions.ts`
- Test: `tests/permissions.test.ts`

**Interfaces:**
- Consumes: —
- Produces: `USER_ROLES = ["user", "agent", "head_coordinator", "customer_service", "super_admin"] as const` + `type UserRole` (exported from both `@/lib/db/types` and `@/lib/db/models`); `PERMISSIONS`, `type Permission`, and `class PermissionMatrix` with `PermissionMatrix.can(role, permission): boolean` (deny-by-default) and `PermissionMatrix.landingRoute(role): string`. Consumed by every later task's guards and redirects.

- [ ] **Step 1: Expand `USER_ROLES` in `lib/db/types.ts`**

Replace:

```ts
export const USER_ROLES = ["user", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];
```

with:

```ts
export const USER_ROLES = [
  "user",
  "agent",
  "head_coordinator",
  "customer_service",
  "super_admin",
] as const;
export type UserRole = (typeof USER_ROLES)[number];
```

- [ ] **Step 2: Expand `USER_ROLES` in `lib/db/models/User.ts`**

`USER_ROLES` is duplicated there. Replace the array (currently `["user", "admin"] as const`) with the same 5-role array as Step 1. Then find the `role` field default in `UserSchema` — it currently defaults to `"user"`; leave the default as `"user"`.

- [ ] **Step 3: Write the failing permission-matrix test**

Create `tests/permissions.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { PermissionMatrix } from "../lib/auth/permissions";

describe("PermissionMatrix.can", () => {
  it("grants super_admin everything", () => {
    for (const p of [
      "roles.manage",
      "users.manage",
      "kyc.review",
      "purchases.review",
      "commissions.manage",
      "packages.manage",
      "reports.financial",
      "reports.sales",
      "system.manage",
    ] as const) {
      expect(PermissionMatrix.can("super_admin", p)).toBe(true);
    }
  });

  it("grants customer_service KYC + purchase review + read but not financials", () => {
    expect(PermissionMatrix.can("customer_service", "kyc.review")).toBe(true);
    expect(PermissionMatrix.can("customer_service", "purchases.review")).toBe(true);
    expect(PermissionMatrix.can("customer_service", "users.read.all")).toBe(true);
    expect(PermissionMatrix.can("customer_service", "reports.financial")).toBe(false);
    expect(PermissionMatrix.can("customer_service", "roles.manage")).toBe(false);
    expect(PermissionMatrix.can("customer_service", "users.manage")).toBe(false);
  });

  it("grants head_coordinator team + own sales/commissions only", () => {
    expect(PermissionMatrix.can("head_coordinator", "team.read")).toBe(true);
    expect(PermissionMatrix.can("head_coordinator", "sales.read.own")).toBe(true);
    expect(PermissionMatrix.can("head_coordinator", "commissions.read.own")).toBe(true);
    expect(PermissionMatrix.can("head_coordinator", "kyc.review")).toBe(false);
    expect(PermissionMatrix.can("head_coordinator", "commissions.manage")).toBe(false);
  });

  it("grants agent only sales.read.own", () => {
    expect(PermissionMatrix.can("agent", "sales.read.own")).toBe(true);
    expect(PermissionMatrix.can("agent", "team.read")).toBe(false);
    expect(PermissionMatrix.can("agent", "kyc.review")).toBe(false);
  });

  it("denies plain user everything", () => {
    expect(PermissionMatrix.can("user", "sales.read.own")).toBe(false);
    expect(PermissionMatrix.can("user", "kyc.review")).toBe(false);
    expect(PermissionMatrix.can("user", "system.manage")).toBe(false);
  });
});

describe("PermissionMatrix.landingRoute", () => {
  it("routes each role to its home", () => {
    expect(PermissionMatrix.landingRoute("super_admin")).toBe("/admin");
    expect(PermissionMatrix.landingRoute("customer_service")).toBe("/admin/kyc");
    expect(PermissionMatrix.landingRoute("head_coordinator")).toBe("/team");
    expect(PermissionMatrix.landingRoute("agent")).toBe("/sales");
    expect(PermissionMatrix.landingRoute("user")).toBe("/dashboard");
  });
});
```

- [ ] **Step 4: Run the test to verify it fails**

Run: `npm run test -- tests/permissions.test.ts`
Expected: FAIL — cannot resolve `../lib/auth/permissions`.

- [ ] **Step 5: Create `lib/auth/permissions.ts`**

```ts
import type { UserRole } from "@/lib/db/types";

export const PERMISSIONS = [
  "roles.manage",
  "users.manage",
  "users.read.all",
  "kyc.review",
  "purchases.review",
  "purchases.read.all",
  "team.read",
  "sales.read.own",
  "commissions.manage",
  "commissions.read.own",
  "packages.manage",
  "reports.financial",
  "reports.sales",
  "system.manage",
  "tickets.handle",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const MATRIX: Record<Permission, UserRole[]> = {
  "roles.manage": ["super_admin"],
  "users.manage": ["super_admin"],
  "users.read.all": ["super_admin", "customer_service"],
  "kyc.review": ["super_admin", "customer_service"],
  "purchases.review": ["super_admin", "customer_service"],
  "purchases.read.all": ["super_admin", "customer_service"],
  "team.read": ["super_admin", "head_coordinator"],
  "sales.read.own": ["super_admin", "head_coordinator", "agent"],
  "commissions.manage": ["super_admin"],
  "commissions.read.own": ["super_admin", "head_coordinator"],
  "packages.manage": ["super_admin"],
  "reports.financial": ["super_admin"],
  "reports.sales": ["super_admin"],
  "system.manage": ["super_admin"],
  "tickets.handle": ["super_admin", "customer_service"],
};

const LANDING: Record<UserRole, string> = {
  super_admin: "/admin",
  customer_service: "/admin/kyc",
  head_coordinator: "/team",
  agent: "/sales",
  user: "/dashboard",
};

export class PermissionMatrix {
  static can(role: UserRole, permission: Permission): boolean {
    const allowed = MATRIX[permission];
    if (!allowed) return false;
    return allowed.includes(role);
  }

  static landingRoute(role: UserRole): string {
    return LANDING[role] ?? "/dashboard";
  }
}
```

Note: `team.read`, `commissions.read.own`, and `sales.read.own` include `super_admin` so the super admin can open coordinator/agent pages for support; row-level scoping in those pages/APIs still narrows the *data*.

- [ ] **Step 6: Run the test to verify it passes**

Run: `npm run test -- tests/permissions.test.ts`
Expected: PASS — all matrix + landingRoute cases green.

- [ ] **Step 7: Confirm the NextAuth type augmentation needs no change**

`types/next-auth.d.ts` declares `role: UserRole` (imported from the model), so it follows the widened union automatically. Run:

Run: `npx tsc --noEmit`
Expected: exit 0. (If any file compared `role === "admin"` as a narrowed literal, tsc will now flag it — those sites are handled in Tasks 5, 6, and 14. If tsc errors here on such a comparison, note the file for those tasks and continue.)

- [ ] **Step 8: Commit**

```bash
git add lib/db/types.ts lib/db/models/User.ts lib/auth/permissions.ts tests/permissions.test.ts && git commit -m "Expand user roles and add central permission matrix

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 3: PPN calculator

**Files:**
- Create: `lib/finance/ppn.ts`
- Test: `tests/ppn.test.ts`

**Interfaces:**
- Consumes: —
- Produces: `PpnCalculator.backOut(grossAmount: number, ppnPct: number): { ppnAmount: number; nettAmount: number }`. Consumed by Task 9 (`PurchaseService.create`), Task 16 (`CommissionService`), Task 23 (reports fallback).

- [ ] **Step 1: Write the failing test**

Create `tests/ppn.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { PpnCalculator } from "../lib/finance/ppn";

describe("PpnCalculator.backOut", () => {
  it("backs 11% PPN out of a 1,000,000 inclusive amount", () => {
    const r = PpnCalculator.backOut(1_000_000, 11);
    expect(r.ppnAmount).toBe(99_099);
    expect(r.nettAmount).toBe(900_901);
    expect(r.ppnAmount + r.nettAmount).toBe(1_000_000);
  });

  it("returns zeros for a zero amount", () => {
    const r = PpnCalculator.backOut(0, 11);
    expect(r.ppnAmount).toBe(0);
    expect(r.nettAmount).toBe(0);
  });

  it("rounds the PPN portion to the nearest rupiah and keeps the sum exact", () => {
    const r = PpnCalculator.backOut(150_000, 11);
    expect(r.ppnAmount).toBe(Math.round((150_000 * 11) / 111));
    expect(r.ppnAmount + r.nettAmount).toBe(150_000);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm run test -- tests/ppn.test.ts`
Expected: FAIL — cannot resolve `../lib/finance/ppn`.

- [ ] **Step 3: Create `lib/finance/ppn.ts`**

```ts
export class PpnCalculator {
  static backOut(
    grossAmount: number,
    ppnPct: number
  ): { ppnAmount: number; nettAmount: number } {
    const gross = Number.isFinite(grossAmount) ? grossAmount : 0;
    const pct = Number.isFinite(ppnPct) ? ppnPct : 0;
    const ppnAmount = Math.round((gross * pct) / (100 + pct));
    return { ppnAmount, nettAmount: gross - ppnAmount };
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm run test -- tests/ppn.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/finance/ppn.ts tests/ppn.test.ts && git commit -m "Add PPN back-out calculator

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 4: Permission guards (API + SSR)

**Files:**
- Modify: `lib/auth/guards.ts`
- Create: `lib/auth/pageGuards.ts`
- Modify: `lib/auth/requireLiveStatus.ts`

**Interfaces:**
- Consumes: `PermissionMatrix.can`, `PermissionMatrix.landingRoute` (Task 2).
- Produces: `AuthGuards.withPermission(permission: Permission, handler: ApiHandler)`; `PageGuards.requirePermission(ctx, permission): Promise<PagePermissionResult>` where a success is `{ allowed: true; viewer: PermittedViewer }` with `PermittedViewer = { id; role; status; email; fullName }`, and a failure is `{ allowed: false; redirect: { destination; permanent: false } }`; `requireLiveStatus` now bounces any non-`user` role on a client route to its `landingRoute`. Consumed by Tasks 5, 6, 18, 20, 21, 22, 23, 24.

- [ ] **Step 1: Add `withPermission` to `AuthGuards`**

In `lib/auth/guards.ts`, add an import at the top:

```ts
import { PermissionMatrix, type Permission } from "@/lib/auth/permissions";
```

Then add this method inside `class AuthGuards`, right after `withRole`:

```ts
  static withPermission(permission: Permission, handler: ApiHandler) {
    return this.withAuth(async (req, res, session) => {
      if (!PermissionMatrix.can(session.user.role, permission)) {
        res.status(403).json({ ok: false, error: { code: "FORBIDDEN", message: "Insufficient permission" } });
        return;
      }
      return handler(req, res, session);
    });
  }
```

- [ ] **Step 2: Create `lib/auth/pageGuards.ts`**

```ts
import type { GetServerSidePropsContext } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { Db } from "@/lib/db/client";
import { User } from "@/lib/db/models";
import type { UserRole, UserStatus } from "@/lib/db/types";
import { PermissionMatrix, type Permission } from "@/lib/auth/permissions";

export interface PermittedViewer {
  id: string;
  role: UserRole;
  status: UserStatus;
  email: string;
  fullName: string;
}

export type PagePermissionResult =
  | { allowed: true; viewer: PermittedViewer }
  | { allowed: false; redirect: { destination: string; permanent: false } };

export class PageGuards {
  static async requirePermission(
    ctx: GetServerSidePropsContext,
    permission: Permission
  ): Promise<PagePermissionResult> {
    const session = await getServerSession(ctx.req, ctx.res, authOptions);
    if (!session?.user?.id) {
      return { allowed: false, redirect: { destination: "/login", permanent: false } };
    }

    await Db.connect();
    const user = await User.findById(session.user.id)
      .select("role status email fullName")
      .lean();
    if (!user) {
      return { allowed: false, redirect: { destination: "/login", permanent: false } };
    }

    const role = user.role as UserRole;
    const status = user.status as UserStatus;

    if (status !== "active") {
      return { allowed: false, redirect: { destination: "/login", permanent: false } };
    }
    if (!PermissionMatrix.can(role, permission)) {
      return {
        allowed: false,
        redirect: { destination: PermissionMatrix.landingRoute(role), permanent: false },
      };
    }

    return {
      allowed: true,
      viewer: {
        id: String(user._id),
        role,
        status,
        email: user.email,
        fullName: user.fullName,
      },
    };
  }
}
```

- [ ] **Step 3: Bounce non-`user` roles out of client routes in `requireLiveStatus`**

In `lib/auth/requireLiveStatus.ts`, add the import:

```ts
import { PermissionMatrix } from "@/lib/auth/permissions";
```

Then, inside `requireLiveStatus`, right after the `if (!user) { ... }` block and before `const liveStatus = user.status as UserStatus;`, insert:

```ts
  const liveRole = user.role as UserRole;
  if (liveRole !== "user") {
    return {
      redirect: { destination: PermissionMatrix.landingRoute(liveRole), permanent: false },
    };
  }
```

- [ ] **Step 4: Verify type-check**

Run: `npx tsc --noEmit`
Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add lib/auth/guards.ts lib/auth/pageGuards.ts lib/auth/requireLiveStatus.ts && git commit -m "Add permission-based API and SSR guards

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 5: Migrate admin API routes from withRole to withPermission

**Files:**
- Modify: every `pages/api/admin/**` route currently wrapped in `AuthGuards.withRole("admin", …)` (enumerated in Step 1).
- Modify: `pages/api/admin/users/index.ts` (role filter enum).

**Interfaces:**
- Consumes: `AuthGuards.withPermission` (Task 4).
- Produces: all admin API routes gated by named permission. Consumed by CS/coordinator/agent access in later tasks.

- [ ] **Step 1: Enumerate the call sites**

Run: `grep -rn 'withRole("admin"' pages/api`
This is the authoritative list to migrate. Every hit is replaced per the mapping in Step 2. (Expected: ~70 hits across `pages/api/admin/**`; `pages/api/admin/affiliates/**` will appear too — leave those untouched here, they are deleted in Task 25.)

- [ ] **Step 2: Apply the permission mapping (per-route)**

For each file from Step 1, replace `AuthGuards.withRole("admin", <handler>)` with `AuthGuards.withPermission("<permission>", <handler>)` using this path→permission rule (longest-prefix wins):

| Path prefix | Permission |
|---|---|
| `pages/api/admin/kyc/**` | `kyc.review` |
| `pages/api/admin/purchases/**` | `purchases.review` |
| `pages/api/admin/users/**` — GET/list/detail handlers | `users.read.all` |
| `pages/api/admin/users/**` — mutating handlers (suspend, reinstate, reset-password, resend-activation, role changes) | `users.manage` |
| `pages/api/admin/reports/**` | `reports.financial` |
| `pages/api/admin/products/**` | `packages.manage` |
| `pages/api/admin/affiliates/**` | *leave as-is — deleted in Task 25* |
| everything else under `pages/api/admin/**` (config, vouchers, brokers, invoices, trading-reports, agreements, user-wpa, simulators, notifications, whatsapp-test, perjanjian-template, questionnaire, sweep) | `system.manage` |

For a file that mixes read and mutation by HTTP method in one handler wrapped once, use the stricter of the two (`users.manage` for the users list+actions file). Do not change `pages/api/cron/**` (those use `CRON_SECRET`, not `withRole`).

- [ ] **Step 3: Worked example — `pages/api/admin/kyc/[userId]/review.ts`**

Change the default export wrapper from:

```ts
export default withMethod("POST", AuthGuards.withRole("admin", handler));
```

to:

```ts
export default withMethod("POST", AuthGuards.withPermission("kyc.review", handler));
```

Apply the identical transformation (swapping only the permission string) to every other file per the table.

- [ ] **Step 4: Widen the role filter in `pages/api/admin/users/index.ts`**

Find the query schema enum (currently `z.enum(["user", "admin", "all"])`) and replace with:

```ts
  role: z.enum(["user", "agent", "head_coordinator", "customer_service", "super_admin", "all"]).optional(),
```

Ensure the list query maps `"all"` to no role filter (keep the existing behavior for that branch).

- [ ] **Step 5: Verify type-check + build**

Run: `npx tsc --noEmit`
Expected: exit 0.

Run: `npm run build`
Expected: build succeeds (exit 0).

- [ ] **Step 6: Commit**

```bash
git add pages/api/admin && git commit -m "Gate admin API routes by named permissions

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 6: Migrate admin page SSR guards to permissions

**Files:**
- Modify: every `pages/admin/**.tsx` whose `getServerSideProps` does an inline `session.user.role !== "admin"` check (enumerated in Step 1).

**Interfaces:**
- Consumes: `PageGuards.requirePermission` (Task 4); pages return props `{ email, name, viewerRole }`.
- Produces: admin pages open to the roles allowed by their permission; each page passes `viewerRole` to the layout (Task 19 renders the correct sidebar).

- [ ] **Step 1: Enumerate the pages**

Run: `grep -rln 'role !== "admin"' pages/admin`
This is the list to migrate. Map each page to a permission with the same path rules as Task 5 (`pages/admin/kyc/**` → `kyc.review`; `pages/admin/purchases/**` → `purchases.review`; `pages/admin/users/**` → `users.read.all`; `pages/admin/reports/**` → `reports.financial`; `pages/admin/products/**` → `packages.manage`; everything else → `system.manage`; `pages/admin/affiliates/**` → leave, deleted in Task 25).

- [ ] **Step 2: Worked conversion — `pages/admin/kyc/index.tsx`**

Current `getServerSideProps` uses `getServerSession` + an inline role check. Replace the whole `getServerSideProps` with the permission-guard form (adjust the page's Props type to include `viewerRole` and pass it through):

```ts
export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "kyc.review");
  if (!result.allowed) return { redirect: result.redirect };
  return {
    props: {
      email: result.viewer.email,
      name: result.viewer.fullName,
      viewerRole: result.viewer.role,
    },
  };
};
```

Add the import at the top of the file:

```ts
import { PageGuards } from "@/lib/auth/pageGuards";
import type { UserRole } from "@/lib/db/types";
```

Extend the page's `Props` type with `viewerRole: UserRole` (and keep whatever data props the page already loaded — fetch them after the guard, reusing `result.viewer` where the old code used the session). Update the page's `getLayout` (bottom of file) to pass the role:

```ts
Page.getLayout = withDashboardLayout("Review KYC");
```

(`withDashboardLayout`, after Task 19, reads `viewerRole` from page props; the second `role` argument becomes an optional fallback.)

- [ ] **Step 3: Apply the same pattern to every enumerated page**

For each page from Step 1: swap the inline session/role block for `PageGuards.requirePermission(ctx, "<permission>")`, return `{ email, name, viewerRole }` alongside the page's existing data props, add the two imports, extend `Props` with `viewerRole: UserRole`, and ensure `getLayout` no longer hardcodes `"admin"`. Pages that loaded data using the old session id should use `result.viewer.id` instead.

- [ ] **Step 4: Verify type-check + build**

Run: `npx tsc --noEmit`
Expected: exit 0.

Run: `npm run build`
Expected: build succeeds.

- [ ] **Step 5: Commit**

```bash
git add pages/admin && git commit -m "Gate admin pages by named permissions and pass viewer role to layout

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 7: User model — headCoordinatorId + role migration script

**Files:**
- Modify: lib/db/models/User.ts
- Create: scripts/migrate-roles.mjs
- Modify: scripts/seed.mjs

**Interfaces:**
- Consumes: `USER_ROLES = ["user", "agent", "head_coordinator", "customer_service", "super_admin"] as const` + `type UserRole` (Task 2, sudah ada di `lib/db/types.ts` DAN `lib/db/models/User.ts`).
- Produces: `IUser.headCoordinatorId?: mongoose.Types.ObjectId` (ref "User", required kondisional saat `role === "agent"`, index `{ headCoordinatorId: 1 }`) — dipakai Task 9 (attribution), Task 13 (registerAgent), Task 20 (changeRole/transferAgent), Task 21 (scoping /team). `scripts/migrate-roles.mjs` — dijalankan sekali per environment sebelum fitur role dipakai.

- [ ] **Step 1: Tambah field `headCoordinatorId` di interface `IUser`** — di `lib/db/models/User.ts`, ganti:
```ts
  referralCode?: string;
  referredBy?: mongoose.Types.ObjectId;
```
menjadi:
```ts
  referralCode?: string;
  referredBy?: mongoose.Types.ObjectId;
  headCoordinatorId?: mongoose.Types.ObjectId;
```

- [ ] **Step 2: Tambah field schema dengan conditional required** — di `UserSchema`, ganti:
```ts
    referralCode: { type: String, unique: true, sparse: true },
    referredBy: { type: Schema.Types.ObjectId, ref: "User" },
```
menjadi:
```ts
    referralCode: { type: String, unique: true, sparse: true },
    referredBy: { type: Schema.Types.ObjectId, ref: "User" },
    headCoordinatorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: function (this: IUser) {
        return this.role === "agent";
      },
    },
```

- [ ] **Step 3: Tambah index `headCoordinatorId`** — ganti:
```ts
UserSchema.index({ status: 1 });
UserSchema.index({ role: 1 });
```
menjadi:
```ts
UserSchema.index({ status: 1 });
UserSchema.index({ role: 1 });
UserSchema.index({ headCoordinatorId: 1 });
```

- [ ] **Step 4: Buat `scripts/migrate-roles.mjs`** — pola koneksi + load `.env.local` ditiru persis dari `scripts/seed.mjs`; `updateMany` idempotent (run kedua match 0 dokumen):
```js
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const envPath = path.join(repoRoot, ".env.local");
if (!existsSync(envPath)) {
  console.error(`Missing ${envPath}. Aborting.`);
  process.exit(1);
}
const env = {};
for (const raw of readFileSync(envPath, "utf8").split("\n")) {
  const line = raw.trim();
  if (!line || line.startsWith("#")) continue;
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (!m) continue;
  let value = m[2];
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1);
  }
  env[m[1]] = value;
}

if (!env.MONGODB_URI || !env.MONGODB_DB) {
  console.error("MONGODB_URI / MONGODB_DB missing in .env.local");
  process.exit(1);
}

mongoose.set("strictQuery", true);
await mongoose.connect(env.MONGODB_URI, { dbName: env.MONGODB_DB });
const db = mongoose.connection.db;
console.log(`Connected to ${env.MONGODB_DB}`);

const userColl = db.collection("user");
const result = await userColl.updateMany(
  { role: "admin" },
  { $set: { role: "super_admin" } }
);
console.log(`✓ Migrated ${result.modifiedCount} user(s): admin → super_admin`);

await mongoose.disconnect();
console.log("Done.");
```

- [ ] **Step 5: Update seed admin user ke `super_admin`** — di `scripts/seed.mjs`, ganti:
```js
    fullName: "Admin govista",
    phone: "628000000000",
    role: "admin",
    status: "active",
```
menjadi:
```js
    fullName: "Admin govista",
    phone: "628000000000",
    role: "super_admin",
    status: "active",
```

- [ ] **Step 6: Verifikasi typecheck + syntax script** — jalankan:
```
npx tsc --noEmit
node --check scripts/migrate-roles.mjs
node --check scripts/seed.mjs
```
Expected: ketiganya exit 0 tanpa output error.

- [ ] **Step 7: Jalankan migrasi di DB dev lokal + cek idempotensi** — jalankan dua kali:
```
node scripts/migrate-roles.mjs
node scripts/migrate-roles.mjs
```
Expected run pertama:
```
Connected to <MONGODB_DB>
✓ Migrated 1 user(s): admin → super_admin
Done.
```
Expected run kedua: baris migrasi menjadi `✓ Migrated 0 user(s): admin → super_admin`.

- [ ] **Step 8: Commit**
```
git add lib/db/models/User.ts scripts/migrate-roles.mjs scripts/seed.mjs
git commit -m "Add headCoordinatorId to User model and admin-to-super_admin migration script

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

### Task 8: ServicePackage — commission percentage fields end-to-end (model, service, API, form)

**Files:**
- Modify: lib/db/models/ServicePackage.ts
- Modify: lib/services/ProductService.ts
- Modify: pages/api/admin/products/index.ts
- Modify: pages/api/admin/products/[id]/index.ts
- Modify: components/admin/ProductForm.tsx
- Modify: pages/admin/products/[id].tsx

**Interfaces:**
- Consumes: — (hanya kode existing; tidak bergantung task sebelumnya).
- Produces: `IServicePackage.headCoordinatorCommissionPct?: number` dan `IServicePackage.developerCommissionPct?: number` (min 0, max 100, optional; absen = resolve 0, TANPA fallback SystemConfig) — dibaca Task 16 `CommissionService.createFromPurchase` saat purchase paid.

- [ ] **Step 1: Tambah 2 field di interface `IServicePackage`** — di `lib/db/models/ServicePackage.ts`, ganti:
```ts
  performanceFeePct?: number;
  /** Affiliate commission % override for this package. If not set, falls back to SystemConfig affiliate.default_commission_pct */
  affiliateCommissionPct?: number;
```
menjadi:
```ts
  performanceFeePct?: number;
  /** Affiliate commission % override for this package. If not set, falls back to SystemConfig affiliate.default_commission_pct */
  affiliateCommissionPct?: number;
  headCoordinatorCommissionPct?: number;
  developerCommissionPct?: number;
```

- [ ] **Step 2: Tambah 2 field di `ServicePackageSchema`** — ganti:
```ts
    performanceFeePct: { type: Number, min: 0, max: 100 },
    affiliateCommissionPct: { type: Number, min: 0, max: 100 },
```
menjadi:
```ts
    performanceFeePct: { type: Number, min: 0, max: 100 },
    affiliateCommissionPct: { type: Number, min: 0, max: 100 },
    headCoordinatorCommissionPct: { type: Number, min: 0, max: 100 },
    developerCommissionPct: { type: Number, min: 0, max: 100 },
```

- [ ] **Step 3: Perluas `ProductInput`** — di `lib/services/ProductService.ts`, ganti:
```ts
export type ProductInput = {
  name: string;
  type: PackageType;
  description: string;
  price: number;
  durationDays: number;
  performanceFeePct?: number;
  features: string[];
  isActive: boolean;
  responsiblePersonId: string;
  nomenclature: string;
};
```
menjadi:
```ts
export type ProductInput = {
  name: string;
  type: PackageType;
  description: string;
  price: number;
  durationDays: number;
  performanceFeePct?: number;
  headCoordinatorCommissionPct?: number;
  developerCommissionPct?: number;
  features: string[];
  isActive: boolean;
  responsiblePersonId: string;
  nomenclature: string;
};
```

- [ ] **Step 4: Validasi 0-100 di `ProductService.validate`** — ganti:
```ts
    if (input.performanceFeePct !== undefined) {
      if (input.performanceFeePct < 0 || input.performanceFeePct > 100) {
        throw new Error("PERFORMANCE_FEE_PCT_INVALID");
      }
    }
```
menjadi:
```ts
    if (input.performanceFeePct !== undefined) {
      if (input.performanceFeePct < 0 || input.performanceFeePct > 100) {
        throw new Error("PERFORMANCE_FEE_PCT_INVALID");
      }
    }
    if (input.headCoordinatorCommissionPct !== undefined) {
      if (input.headCoordinatorCommissionPct < 0 || input.headCoordinatorCommissionPct > 100) {
        throw new Error("HEAD_COORDINATOR_COMMISSION_PCT_INVALID");
      }
    }
    if (input.developerCommissionPct !== undefined) {
      if (input.developerCommissionPct < 0 || input.developerCommissionPct > 100) {
        throw new Error("DEVELOPER_COMMISSION_PCT_INVALID");
      }
    }
```

- [ ] **Step 5: Whitelist zod POST** — di `pages/api/admin/products/index.ts`, ganti:
```ts
  performanceFeePct: z.coerce.number().min(0).max(100).optional(),
  features: z.array(z.string().min(1).max(200)).default([]),
```
menjadi:
```ts
  performanceFeePct: z.coerce.number().min(0).max(100).optional(),
  headCoordinatorCommissionPct: z.coerce.number().min(0).max(100).optional(),
  developerCommissionPct: z.coerce.number().min(0).max(100).optional(),
  features: z.array(z.string().min(1).max(200)).default([]),
```

- [ ] **Step 6: Whitelist zod PATCH** — di `pages/api/admin/products/[id]/index.ts`, ganti:
```ts
  performanceFeePct: z.coerce.number().min(0).max(100).optional(),
  features: z.array(z.string().min(1).max(200)).optional(),
```
menjadi:
```ts
  performanceFeePct: z.coerce.number().min(0).max(100).optional(),
  headCoordinatorCommissionPct: z.coerce.number().min(0).max(100).optional(),
  developerCommissionPct: z.coerce.number().min(0).max(100).optional(),
  features: z.array(z.string().min(1).max(200)).optional(),
```

- [ ] **Step 7: Expose 2 field di response GET detail** — masih di `pages/api/admin/products/[id]/index.ts`, ganti:
```ts
      performanceFeePct: item.performanceFeePct ?? null,
      features: item.features,
```
menjadi:
```ts
      performanceFeePct: item.performanceFeePct ?? null,
      headCoordinatorCommissionPct: item.headCoordinatorCommissionPct ?? null,
      developerCommissionPct: item.developerCommissionPct ?? null,
      features: item.features,
```

- [ ] **Step 8: Perluas `ProductFormValue` + `EMPTY`** — di `components/admin/ProductForm.tsx`, ganti:
```ts
  performanceFeePct: number | "";
  features: string[];
```
menjadi:
```ts
  performanceFeePct: number | "";
  headCoordinatorCommissionPct: number | "";
  developerCommissionPct: number | "";
  features: string[];
```
lalu ganti:
```ts
  performanceFeePct: "",
  features: [],
```
menjadi:
```ts
  performanceFeePct: "",
  headCoordinatorCommissionPct: "",
  developerCommissionPct: "",
  features: [],
```

- [ ] **Step 9: Kirim 2 field di body submit (string kosong → undefined)** — di fungsi `submit`, ganti:
```ts
        performanceFeePct: form.performanceFeePct === "" ? undefined : Number(form.performanceFeePct),
        features: form.features.map((f) => f.trim()).filter(Boolean),
```
menjadi:
```ts
        performanceFeePct: form.performanceFeePct === "" ? undefined : Number(form.performanceFeePct),
        headCoordinatorCommissionPct:
          form.headCoordinatorCommissionPct === "" ? undefined : Number(form.headCoordinatorCommissionPct),
        developerCommissionPct:
          form.developerCommissionPct === "" ? undefined : Number(form.developerCommissionPct),
        features: form.features.map((f) => f.trim()).filter(Boolean),
```
Catatan perilaku (sama persis dengan `performanceFeePct` existing): saat EDIT, mengosongkan input mengirim `undefined` → key di-drop `JSON.stringify` → PATCH `$set` tidak menghapus nilai lama di DB. Untuk mematikan komisi paket, admin mengisi `0`, bukan mengosongkan field.

- [ ] **Step 10: Tambah 2 input di UI form** — masih di `components/admin/ProductForm.tsx`, ganti (penutup grid 3 kolom harga/durasi/pfp):
```tsx
                placeholder="kosongkan jika tidak relevan"
              />
            </div>
          </div>
        </div>
      </section>
```
menjadi:
```tsx
                placeholder="kosongkan jika tidak relevan"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="hcpct">Komisi Koordinator (%)</Label>
              <Input
                id="hcpct"
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={form.headCoordinatorCommissionPct}
                onChange={(e) =>
                  setField(
                    "headCoordinatorCommissionPct",
                    e.target.value === "" ? "" : Number(e.target.value) || 0
                  )
                }
                placeholder="kosongkan jika tanpa komisi"
              />
              <p className="text-xs text-slate-500">
                Dihitung dari nilai nett (setelah PPN) saat pembelian lunas. Isi 0 untuk menonaktifkan.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="devpct">Komisi Developer (%)</Label>
              <Input
                id="devpct"
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={form.developerCommissionPct}
                onChange={(e) =>
                  setField(
                    "developerCommissionPct",
                    e.target.value === "" ? "" : Number(e.target.value) || 0
                  )
                }
                placeholder="kosongkan jika tanpa komisi"
              />
              <p className="text-xs text-slate-500">
                Dihitung dari nilai nett (setelah PPN) saat pembelian lunas. Isi 0 untuk menonaktifkan.
              </p>
            </div>
          </div>
        </div>
      </section>
```

- [ ] **Step 11: Isi 2 field di props SSR halaman edit** — di `pages/admin/products/[id].tsx` (`getServerSideProps`, objek `product`), ganti:
```ts
        performanceFeePct: p.performanceFeePct ?? "",
        features: p.features ?? [],
```
menjadi:
```ts
        performanceFeePct: p.performanceFeePct ?? "",
        headCoordinatorCommissionPct: p.headCoordinatorCommissionPct ?? "",
        developerCommissionPct: p.developerCommissionPct ?? "",
        features: p.features ?? [],
```

- [ ] **Step 12: Verifikasi typecheck** — jalankan:
```
npx tsc --noEmit
```
Expected: exit 0 tanpa error.

- [ ] **Step 13: Commit**
```
git add lib/db/models/ServicePackage.ts lib/services/ProductService.ts pages/api/admin/products/index.ts "pages/api/admin/products/[id]/index.ts" components/admin/ProductForm.tsx "pages/admin/products/[id].tsx"
git commit -m "Add per-package head coordinator and developer commission percentage fields

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

### Task 9: Purchase — attribution & taxes snapshot di checkout

**Files:**
- Modify: lib/db/models/Purchase.ts
- Modify: lib/services/PurchaseService.ts

**Interfaces:**
- Consumes: `PpnCalculator.backOut(grossAmount: number, ppnPct: number): { ppnAmount: number; nettAmount: number }` dari `@/lib/finance/ppn` (Task 3); `IUser.headCoordinatorId?: mongoose.Types.ObjectId` (Task 7); `SystemConfigService.get<T>(key, fallback?)` existing dengan key `"tax.ppn_pct"` (sama dengan `KEY_PPN` di InvoiceService, default 11).
- Produces: `IPurchase.attribution?: { agentId?: mongoose.Types.ObjectId; headCoordinatorId?: mongoose.Types.ObjectId }` dan `IPurchase.taxes?: { ppnPct: number; ppnAmount: number; nettAmount: number }`, terisi di `PurchaseService.create` — dibaca Task 16 (`CommissionService.createFromPurchase`, dengan fallback hitung sendiri bila snapshot absen) dan Task 23-24 (ReportsService).

- [ ] **Step 1: Tambah sub-doc di interface `IPurchase`** — di `lib/db/models/Purchase.ts`, ganti:
```ts
  discountPct?: number;
  discountAmount?: number;
  status: PurchaseStatus;
```
menjadi:
```ts
  discountPct?: number;
  discountAmount?: number;
  attribution?: {
    agentId?: mongoose.Types.ObjectId;
    headCoordinatorId?: mongoose.Types.ObjectId;
  };
  taxes?: {
    ppnPct: number;
    ppnAmount: number;
    nettAmount: number;
  };
  status: PurchaseStatus;
```

- [ ] **Step 2: Tambah sub-doc di `PurchaseSchema`** — ganti:
```ts
    discountPct: { type: Number, min: 0, max: 100 },
    discountAmount: { type: Number, min: 0 },
    status: { type: String, enum: PURCHASE_STATUSES, default: "pending", required: true },
```
menjadi:
```ts
    discountPct: { type: Number, min: 0, max: 100 },
    discountAmount: { type: Number, min: 0 },
    attribution: {
      agentId: { type: Schema.Types.ObjectId, ref: "User" },
      headCoordinatorId: { type: Schema.Types.ObjectId, ref: "User" },
    },
    taxes: {
      ppnPct: { type: Number },
      ppnAmount: { type: Number },
      nettAmount: { type: Number },
    },
    status: { type: String, enum: PURCHASE_STATUSES, default: "pending", required: true },
```

- [ ] **Step 3: Import `PpnCalculator` di PurchaseService** — di `lib/services/PurchaseService.ts`, ganti:
```ts
import { env } from "@/lib/env";
import { Flip, type FlipWebhookPayload } from "@/lib/flip";
```
menjadi:
```ts
import { env } from "@/lib/env";
import { PpnCalculator } from "@/lib/finance/ppn";
import { Flip, type FlipWebhookPayload } from "@/lib/flip";
```

- [ ] **Step 4: Resolve attribution + taxes di `PurchaseService.create`** — titik persis: setelah resolusi voucher/amount, sebelum `Purchase.create`. Ganti:
```ts
    const no = await this.uniquePurchaseNo();
    const ttlHours = 168;
    const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000);
    const paymentMethod = await this.resolveDefaultPaymentMethod();
```
menjadi:
```ts
    const no = await this.uniquePurchaseNo();
    const ttlHours = 168;
    const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000);
    const paymentMethod = await this.resolveDefaultPaymentMethod();
    const amount = voucherSnapshot ? voucherSnapshot.final : pkg.price;

    let attribution: { agentId: Types.ObjectId; headCoordinatorId?: Types.ObjectId } | undefined;
    if (user.referredBy) {
      const referrer = await User.findById(user.referredBy).select("role headCoordinatorId");
      if (referrer && referrer.role === "agent") {
        attribution = {
          agentId: referrer._id,
          headCoordinatorId: referrer.headCoordinatorId ?? undefined,
        };
      }
    }

    const ppnPct = (await SystemConfigService.get<number>("tax.ppn_pct")) ?? 11;
    const { ppnAmount, nettAmount } = PpnCalculator.backOut(amount, ppnPct);
```

- [ ] **Step 5: Tulis snapshot ke dokumen purchase** — masih di `PurchaseService.create`, ganti:
```ts
      amount: voucherSnapshot ? voucherSnapshot.final : pkg.price,
      originalAmount: voucherSnapshot ? voucherSnapshot.original : undefined,
      voucherId: voucherSnapshot ? voucherSnapshot.voucherId : undefined,
      voucherCode: voucherSnapshot ? voucherSnapshot.code : undefined,
      discountPct: voucherSnapshot ? voucherSnapshot.pct : undefined,
      discountAmount: voucherSnapshot ? voucherSnapshot.discount : undefined,
      status: "awaiting_signature",
```
menjadi:
```ts
      amount,
      originalAmount: voucherSnapshot ? voucherSnapshot.original : undefined,
      voucherId: voucherSnapshot ? voucherSnapshot.voucherId : undefined,
      voucherCode: voucherSnapshot ? voucherSnapshot.code : undefined,
      discountPct: voucherSnapshot ? voucherSnapshot.pct : undefined,
      discountAmount: voucherSnapshot ? voucherSnapshot.discount : undefined,
      attribution,
      taxes: { ppnPct, ppnAmount, nettAmount },
      status: "awaiting_signature",
```

- [ ] **Step 6: Verifikasi typecheck** — jalankan:
```
npx tsc --noEmit
```
Expected: exit 0 tanpa error.

- [ ] **Step 7: Commit**
```
git add lib/db/models/Purchase.ts lib/services/PurchaseService.ts
git commit -m "Snapshot agent attribution and PPN tax breakdown on purchase creation

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

### Task 10: Backfill script — tax snapshot untuk purchase paid lama

**Files:**
- Create: scripts/backfill-purchase-taxes.mjs

**Interfaces:**
- Consumes: shape `taxes: { ppnPct, ppnAmount, nettAmount }` (Task 9); rumus back-out identik `PpnCalculator.backOut` (Task 3): `ppnAmount = Math.round(gross * ppnPct / (100 + ppnPct))`, `nettAmount = gross - ppnAmount`; key SystemConfig `"tax.ppn_pct"` default 11.
- Produces: `scripts/backfill-purchase-taxes.mjs` — dijalankan sekali per environment sebelum reports v2 (Task 23) agar snapshot lengkap; TIDAK menyentuh `attribution` (legacy tanpa data agent, sesuai spec §10.3).

- [ ] **Step 1: Buat `scripts/backfill-purchase-taxes.mjs`** — pola koneksi ditiru persis dari `scripts/seed.mjs`; idempotent via filter `taxes: { $exists: false }` (di query DAN di kondisi `updateOne`); hanya `status: "paid"`; tidak menulis `updatedAt` (backfill murni, bukan mutasi bisnis):
```js
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const envPath = path.join(repoRoot, ".env.local");
if (!existsSync(envPath)) {
  console.error(`Missing ${envPath}. Aborting.`);
  process.exit(1);
}
const env = {};
for (const raw of readFileSync(envPath, "utf8").split("\n")) {
  const line = raw.trim();
  if (!line || line.startsWith("#")) continue;
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (!m) continue;
  let value = m[2];
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1);
  }
  env[m[1]] = value;
}

if (!env.MONGODB_URI || !env.MONGODB_DB) {
  console.error("MONGODB_URI / MONGODB_DB missing in .env.local");
  process.exit(1);
}

mongoose.set("strictQuery", true);
await mongoose.connect(env.MONGODB_URI, { dbName: env.MONGODB_DB });
const db = mongoose.connection.db;
console.log(`Connected to ${env.MONGODB_DB}`);

const sysColl = db.collection("system_config");
const ppnCfg = await sysColl.findOne({ key: "tax.ppn_pct" });
const ppnPct = typeof ppnCfg?.value === "number" ? ppnCfg.value : 11;

const purchaseColl = db.collection("purchase");
const totalPaid = await purchaseColl.countDocuments({ status: "paid" });
const cursor = purchaseColl.find({ status: "paid", taxes: { $exists: false } });

let updated = 0;
for await (const doc of cursor) {
  const gross = typeof doc.amount === "number" ? doc.amount : 0;
  const ppnAmount = Math.round((gross * ppnPct) / (100 + ppnPct));
  const nettAmount = gross - ppnAmount;
  const result = await purchaseColl.updateOne(
    { _id: doc._id, taxes: { $exists: false } },
    { $set: { taxes: { ppnPct, ppnAmount, nettAmount } } }
  );
  if (result.modifiedCount === 1) updated += 1;
}

console.log(`✓ Backfilled taxes on ${updated} paid purchase(s) (ppnPct=${ppnPct})`);
console.log(`- ${totalPaid - updated} paid purchase(s) already had taxes, skipped`);

await mongoose.disconnect();
console.log("Done.");
```

- [ ] **Step 2: Verifikasi syntax** — jalankan:
```
node --check scripts/backfill-purchase-taxes.mjs
```
Expected: exit 0 tanpa output.

- [ ] **Step 3: Jalankan backfill di DB dev lokal** — jalankan:
```
node scripts/backfill-purchase-taxes.mjs
```
Expected output (N = jumlah purchase paid lama tanpa `taxes`, M = sisanya):
```
Connected to <MONGODB_DB>
✓ Backfilled taxes on N paid purchase(s) (ppnPct=11)
- M paid purchase(s) already had taxes, skipped
Done.
```

- [ ] **Step 4: Cek idempotensi** — jalankan lagi:
```
node scripts/backfill-purchase-taxes.mjs
```
Expected: baris pertama menjadi `✓ Backfilled taxes on 0 paid purchase(s) (ppnPct=11)` dan baris kedua `- <total paid> paid purchase(s) already had taxes, skipped`.

- [ ] **Step 5: Verifikasi hasil di DB (spot check)** — jalankan:
```
node -e "import('mongoose').then(async (m)=>{const fs=await import('node:fs');const env={};for(const raw of fs.readFileSync('.env.local','utf8').split('\n')){const mm=raw.trim().match(/^([A-Z0-9_]+)=(.*)$/);if(mm)env[mm[1]]=mm[2].replace(/^[\"']|[\"']$/g,'');}await m.default.connect(env.MONGODB_URI,{dbName:env.MONGODB_DB});const n=await m.default.connection.db.collection('purchase').countDocuments({status:'paid',taxes:{\$exists:false}});console.log('paid without taxes:',n);await m.default.disconnect();})"
```
Expected output: `paid without taxes: 0`.

- [ ] **Step 6: Commit**
```
git add scripts/backfill-purchase-taxes.mjs
git commit -m "Add idempotent backfill script for purchase PPN tax snapshots

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 11: ReferralService + endpoint validasi referral + fondasi notif/WA agent

**Files:**
- Create: lib/services/ReferralService.ts
- Create: pages/api/referral/validate.ts
- Modify: lib/db/models/UserNotification.ts
- Modify: lib/email/templates.ts
- Modify: lib/services/RegistrationService.ts
- Test: tests/referral-code.test.ts

**Interfaces:**
- Consumes: `UserRole` dari `@/lib/db/types` (Task 2, sudah 5 role); `withMethod(methods, handler)` dari `lib/api/withMethod.ts`; `ApiResponse.ok/validationError` dari `lib/api/response.ts`; model `User` (field `referralCode`, `fullName`, `status`, `role`).
- Produces: `ReferralService.generateCode(): string`; `ReferralService.ensureCode(userId: Types.ObjectId | string): Promise<string>`; `ReferralService.resolveActiveByRole(code: string, role: UserRole): Promise<{ userId: Types.ObjectId; fullName: string } | null>`; route `GET /api/referral/validate?code=X&kind=agent|head_coordinator` → `data { valid: boolean, ownerName: string | null }` (tanpa auth); **DIPINDAH DARI KONTRAK TASK 16 ke sini** (agar Task 12–14 aman): `NOTIF_TYPES` += `"commission_earned"`, `"commission_paid"`, `"agent_registered"` dan `WhatsAppTemplates.agentWelcome(fullName: string, portalUrl: string): string` — Task 16 TIDAK boleh menambah ulang keduanya (Task 16 tinggal menambah `AUDIT_ACTIONS`).

- [ ] **Step 1: Buat lib/services/ReferralService.ts**

```ts
import crypto from "crypto";
import type { Types } from "mongoose";
import { User } from "@/lib/db/models";
import type { UserRole } from "@/lib/db/types";

const REF_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const REF_CODE_LEN = 8;

export class ReferralService {
  static generateCode(): string {
    const bytes = crypto.randomBytes(REF_CODE_LEN);
    let out = "";
    for (let i = 0; i < REF_CODE_LEN; i++) {
      out += REF_CODE_ALPHABET[bytes[i] % REF_CODE_ALPHABET.length];
    }
    return out;
  }

  static async ensureCode(userId: Types.ObjectId | string): Promise<string> {
    const user = await User.findById(userId);
    if (!user) throw new Error("USER_NOT_FOUND");
    if (user.referralCode) return user.referralCode;

    for (let i = 0; i < 8; i++) {
      const code = this.generateCode();
      const dup = await User.exists({ referralCode: code });
      if (!dup) {
        user.referralCode = code;
        await user.save();
        return code;
      }
    }
    throw new Error("REF_CODE_GENERATION_FAILED");
  }

  static async resolveActiveByRole(
    code: string,
    role: UserRole
  ): Promise<{ userId: Types.ObjectId; fullName: string } | null> {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return null;
    const u = await User.findOne({ referralCode: normalized, role, status: "active" })
      .select("_id fullName")
      .lean();
    return u ? { userId: u._id as Types.ObjectId, fullName: u.fullName } : null;
  }
}
```

- [ ] **Step 2: Buat pages/api/referral/validate.ts (route publik tanpa auth)**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { ReferralService } from "@/lib/services/ReferralService";

const Query = z.object({
  code: z.string().min(1).max(32),
  kind: z.enum(["agent", "head_coordinator"]),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const parsed = Query.safeParse(req.query);
  if (!parsed.success) {
    return ApiResponse.validationError(res, parsed.error.flatten());
  }

  await Db.connect();
  const owner = await ReferralService.resolveActiveByRole(parsed.data.code, parsed.data.kind);
  ApiResponse.ok(res, { valid: Boolean(owner), ownerName: owner?.fullName ?? null });
}

export default withMethod("GET", handler);
```

- [ ] **Step 3: Tambah 3 tipe notifikasi baru di lib/db/models/UserNotification.ts**

Kode lama:

```ts
  "affiliate_commission_earned",
  "affiliate_commission_paid",
  "package_content_published",
  "info",
] as const;
```

Kode baru:

```ts
  "affiliate_commission_earned",
  "affiliate_commission_paid",
  "commission_earned",
  "commission_paid",
  "agent_registered",
  "package_content_published",
  "info",
] as const;
```

- [ ] **Step 4: Tambah WhatsAppTemplates.agentWelcome di lib/email/templates.ts**

Kode lama (method pertama di `class WhatsAppTemplates`):

```ts
  static welcome(fullName: string, portalUrl: string): string {
    return `Halo ${fullName}, terima kasih telah mendaftar di *govista*. 🎉\n\nLangkah berikutnya: lengkapi kuesioner profil risiko, lalu aktifkan akun Anda lewat tautan yang kami kirim ke email Anda.\n\nMasuk ke portal: ${portalUrl}`;
  }
```

Kode baru:

```ts
  static welcome(fullName: string, portalUrl: string): string {
    return `Halo ${fullName}, terima kasih telah mendaftar di *govista*. 🎉\n\nLangkah berikutnya: lengkapi kuesioner profil risiko, lalu aktifkan akun Anda lewat tautan yang kami kirim ke email Anda.\n\nMasuk ke portal: ${portalUrl}`;
  }

  static agentWelcome(fullName: string, portalUrl: string): string {
    return `Halo ${fullName}, selamat bergabung sebagai *agent govista*. 🎉\n\nAktifkan akun Anda lewat tautan yang kami kirim ke email Anda, lalu masuk untuk melihat link referral dan rekap penjualan Anda.\n\nMasuk ke portal: ${portalUrl}`;
  }
```

- [ ] **Step 5: Hentikan generate referralCode untuk klien di lib/services/RegistrationService.ts**

Kode lama:

```ts
    // 6. Auto-generate own referralCode (so user can refer others)
    await AffiliateService.ensureReferralCode(user._id);

    void NotificationService.sendWhatsApp({
```

Kode baru:

```ts
    void NotificationService.sendWhatsApp({
```

(Import `AffiliateService` DIBIARKAN — masih dipakai `resolveReferrer` sampai diganti di Task 12. Pemakai lain `ensureReferralCode` hanya `pages/api/affiliate/me.ts` yang dihapus di Task 25.)

- [ ] **Step 6: Buat tests/referral-code.test.ts (logika murni, tanpa DB)**

```ts
import { describe, expect, it } from "vitest";
import { ReferralService } from "../lib/services/ReferralService";

describe("ReferralService.generateCode", () => {
  it("returns 8 chars from the 32-symbol alphabet without 0/O/1/I", () => {
    for (let i = 0; i < 200; i++) {
      const code = ReferralService.generateCode();
      expect(code).toHaveLength(8);
      expect(code).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
      expect(code).not.toMatch(/[0O1I]/);
    }
  });

  it("produces varying codes", () => {
    const codes = new Set(Array.from({ length: 50 }, () => ReferralService.generateCode()));
    expect(codes.size).toBeGreaterThan(1);
  });
});
```

- [ ] **Step 7: Verifikasi type-check + unit test**

```bash
cd /Users/rahmatjulizar/Documents/Wisnu/govista && npx tsc --noEmit
```

Expected: exit 0 tanpa error.

```bash
cd /Users/rahmatjulizar/Documents/Wisnu/govista && npm run test
```

Expected: seluruh test pass, termasuk 2 test `ReferralService.generateCode`.

- [ ] **Step 8: Commit**

```bash
cd /Users/rahmatjulizar/Documents/Wisnu/govista && git add lib/services/ReferralService.ts pages/api/referral/validate.ts lib/db/models/UserNotification.ts lib/email/templates.ts lib/services/RegistrationService.ts tests/referral-code.test.ts && git commit -m "Add ReferralService, referral validation endpoint, and agent notif/WA foundations

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 12: Registrasi klien wajib kode referral agent

**Files:**
- Modify: lib/services/RegistrationService.ts
- Modify: pages/api/register/index.ts
- Modify: pages/register.tsx

**Interfaces:**
- Consumes: `ReferralService.resolveActiveByRole(code: string, role: UserRole): Promise<{ userId: Types.ObjectId; fullName: string } | null>` (Task 11); `GET /api/referral/validate?code=X&kind=agent` → `{ ok: true, data: { valid: boolean, ownerName: string | null } }` (Task 11).
- Produces: `RegistrationService.register(input)` dengan `referralCode: string` WAJIB, throw `Error("REFERRAL_INVALID")` bila kode bukan milik agent aktif, `referredBy` = agent (dibaca `PurchaseService.create` untuk attribution di Task 9); `POST /api/register` balas 400 `REFERRAL_INVALID` dengan `details.fieldErrors.referralCode`.

- [ ] **Step 1: Ganti import AffiliateService → ReferralService di lib/services/RegistrationService.ts**

Kode lama:

```ts
import bcrypt from "bcryptjs";
import { Agreement, User } from "@/lib/db/models";
import { env } from "@/lib/env";
import { AffiliateService } from "./AffiliateService";
import { NotificationService } from "./NotificationService";
import { WhatsAppTemplates } from "@/lib/email/templates";
```

Kode baru:

```ts
import bcrypt from "bcryptjs";
import { Agreement, User } from "@/lib/db/models";
import { env } from "@/lib/env";
import { NotificationService } from "./NotificationService";
import { ReferralService } from "./ReferralService";
import { WhatsAppTemplates } from "@/lib/email/templates";
```

- [ ] **Step 2: Jadikan referralCode wajib di tipe RegisterInput**

Kode lama:

```ts
type RegisterInput = {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  /**
   * Composite version `tos:vX|privacy:vY` sejak 2026-05-23.
   * Legacy single-string `vX` masih diterima untuk backward-compat (audit
   * user yg sudah daftar sebelum split).
   */
  agreementVersion: string;
  /** Optional ?ref= referral code captured at registration */
  referralCode?: string;
};
```

Kode baru:

```ts
type RegisterInput = {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  agreementVersion: string;
  referralCode: string;
};
```

- [ ] **Step 3: Ganti resolusi referrer best-effort → wajib agent aktif**

Kode lama:

```ts
    // 4. Resolve referrer (best-effort; invalid code is silently ignored)
    let referredBy: import("mongoose").Types.ObjectId | undefined;
    if (input.referralCode) {
      const ref = await AffiliateService.resolveReferrer(input.referralCode.trim().toUpperCase());
      if (ref) referredBy = ref;
    }
```

Kode baru:

```ts
    const agent = await ReferralService.resolveActiveByRole(input.referralCode, "agent");
    if (!agent) throw new Error("REFERRAL_INVALID");
```

Lalu di blok `User.create` (masih di method `register`), kode lama:

```ts
      agreementVersion: input.agreementVersion,
      referredBy,
    });
```

Kode baru:

```ts
      agreementVersion: input.agreementVersion,
      referredBy: agent.userId,
    });
```

- [ ] **Step 4: Zod referralCode wajib + mapping REFERRAL_INVALID di pages/api/register/index.ts**

Kode lama:

```ts
  agreementVersion: z.string().min(1),
  referralCode: z.string().min(4).max(16).optional(),
});
```

Kode baru:

```ts
  agreementVersion: z.string().min(1),
  referralCode: z.string().min(4).max(16),
});
```

Kode lama:

```ts
    if (code === "AGREEMENT_VERSION_INVALID") {
      return ApiResponse.error(res, "AGREEMENT_VERSION_INVALID", "Versi agreement tidak valid", 400);
    }
    throw err;
```

Kode baru:

```ts
    if (code === "AGREEMENT_VERSION_INVALID") {
      return ApiResponse.error(res, "AGREEMENT_VERSION_INVALID", "Versi agreement tidak valid", 400);
    }
    if (code === "REFERRAL_INVALID") {
      return ApiResponse.error(
        res,
        "REFERRAL_INVALID",
        "Kode referral agent tidak valid atau tidak aktif",
        400,
        { fieldErrors: { referralCode: ["Kode referral agent tidak valid atau tidak aktif"] } }
      );
    }
    throw err;
```

- [ ] **Step 5: Tambah state cek live kode referral di pages/register.tsx**

Kode lama:

```tsx
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);

  // Pre-fill referral from URL on first hydration. User can still edit/clear.
  useEffect(() => {
```

Kode baru:

```tsx
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);
  const [refCheck, setRefCheck] = useState<{
    state: "idle" | "checking" | "valid" | "invalid";
    ownerName: string | null;
  }>({ state: "idle", ownerName: null });

  useEffect(() => {
```

- [ ] **Step 6: Tambah effect debounce validasi kode ke /api/referral/validate**

Kode lama:

```tsx
  useEffect(() => {
    fetch("/api/agreements/active")
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) setAgreements(j.data as ActiveAgreements);
      })
      .finally(() => setAgreementLoading(false));
  }, []);
```

Kode baru:

```tsx
  useEffect(() => {
    fetch("/api/agreements/active")
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) setAgreements(j.data as ActiveAgreements);
      })
      .finally(() => setAgreementLoading(false));
  }, []);

  useEffect(() => {
    const code = form.referralCode.trim().toUpperCase();
    if (code.length < 4) {
      setRefCheck({ state: "idle", ownerName: null });
      return;
    }
    let cancelled = false;
    setRefCheck({ state: "checking", ownerName: null });
    const t = setTimeout(() => {
      fetch(`/api/referral/validate?code=${encodeURIComponent(code)}&kind=agent`)
        .then((r) => r.json())
        .then((j) => {
          if (cancelled) return;
          if (j.ok && j.data.valid) {
            setRefCheck({ state: "valid", ownerName: j.data.ownerName as string });
          } else {
            setRefCheck({ state: "invalid", ownerName: null });
          }
        })
        .catch(() => {
          if (!cancelled) setRefCheck({ state: "invalid", ownerName: null });
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [form.referralCode]);
```

- [ ] **Step 7: Ganti seluruh handleSubmit (kode wajib + mapping REFERRAL_INVALID)**

Ganti seluruh fungsi `handleSubmit` (dari `const handleSubmit = async (e: React.FormEvent) => {` sampai `};` penutupnya) dengan:

```tsx
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedRef = form.referralCode.trim().toUpperCase();
    if (form.password !== form.passwordConfirm) {
      setError("Konfirmasi password tidak cocok");
      return;
    }
    if (!trimmedRef) {
      setError("Kode referral agent wajib diisi");
      return;
    }
    if (!form.agreed) {
      setError("Anda harus menyetujui Syarat & Ketentuan dan Kebijakan Privasi");
      return;
    }
    if (!agreements) {
      setError("Belum bisa daftar — dokumen S&K / Kebijakan Privasi belum tersedia");
      return;
    }

    setLoading(true);
    try {
      const compositeVersion = `tos:${agreements.tos.version}|privacy:${agreements.privacy.version}`;
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.email,
          password: form.password,
          fullName: form.fullName,
          phone: form.phone,
          agreementVersion: compositeVersion,
          referralCode: trimmedRef,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        if (json.error?.code === "REFERRAL_INVALID") {
          setRefCheck({ state: "invalid", ownerName: null });
          setError("Kode referral agent tidak valid atau tidak aktif. Minta kode terbaru dari agent Anda.");
          return;
        }
        const details = json.error?.details as
          | { fieldErrors?: Record<string, string[]>; formErrors?: string[] }
          | undefined;
        const fieldErrors = details?.fieldErrors;
        if (json.error?.code === "VALIDATION_ERROR" && fieldErrors) {
          const fieldLabels: Record<string, string> = {
            email: "Email",
            password: "Password",
            fullName: "Nama lengkap",
            phone: "No. handphone",
            agreementVersion: "Syarat & Ketentuan / Kebijakan Privasi",
            referralCode: "Kode referral agent",
          };
          const lines = Object.entries(fieldErrors)
            .filter(([, msgs]) => Array.isArray(msgs) && msgs.length > 0)
            .map(([field, msgs]) => `${fieldLabels[field] ?? field}: ${(msgs as string[]).join("; ")}`);
          setError(lines.length ? lines.join(" • ") : (json.error?.message ?? "Pendaftaran gagal"));
        } else {
          setError(json.error?.message ?? "Pendaftaran gagal");
        }
        return;
      }
      router.push(json.data.redirect);
    } finally {
      setLoading(false);
    }
  };
```

- [ ] **Step 8: Ganti field referral jadi wajib + feedback live**

Kode lama:

```tsx
          <Reveal index={4} className="space-y-1.5">
            <Label htmlFor="referralCode">Kode referral (opsional)</Label>
            <Input
              id="referralCode"
              value={form.referralCode}
              onChange={(e) => setField("referralCode", e.target.value.toUpperCase())}
              placeholder="Kosongkan jika tidak punya"
              className="font-mono uppercase"
              maxLength={32}
            />
            {refFromUrl && form.referralCode === refFromUrl && (
              <p className="text-xs text-slate-500">
                Otomatis terisi dari undangan referral.
              </p>
            )}
          </Reveal>
```

Kode baru:

```tsx
          <Reveal index={4} className="space-y-1.5">
            <Label htmlFor="referralCode">Kode referral agent</Label>
            <Input
              id="referralCode"
              required
              value={form.referralCode}
              onChange={(e) => setField("referralCode", e.target.value.toUpperCase())}
              placeholder="Masukkan kode dari agent Anda"
              className="font-mono uppercase"
              maxLength={16}
            />
            {refCheck.state === "checking" && (
              <p className="text-xs text-slate-500">Memeriksa kode…</p>
            )}
            {refCheck.state === "valid" && (
              <p className="text-xs font-medium text-emerald-700">
                Anda akan terdaftar di bawah: {refCheck.ownerName}
              </p>
            )}
            {refCheck.state === "invalid" && (
              <p className="text-xs text-red-600">Kode referral tidak valid atau tidak aktif.</p>
            )}
            {refFromUrl && form.referralCode === refFromUrl && refCheck.state === "idle" && (
              <p className="text-xs text-slate-500">Otomatis terisi dari undangan referral.</p>
            )}
          </Reveal>
```

- [ ] **Step 9: Verifikasi type-check**

```bash
cd /Users/rahmatjulizar/Documents/Wisnu/govista && npx tsc --noEmit
```

Expected: exit 0 tanpa error.

- [ ] **Step 10: Commit**

```bash
cd /Users/rahmatjulizar/Documents/Wisnu/govista && git add lib/services/RegistrationService.ts pages/api/register/index.ts pages/register.tsx && git commit -m "Require active agent referral code for client registration

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 13: Jalur registrasi agent (/register/agent)

**Files:**
- Modify: lib/services/RegistrationService.ts
- Create: pages/api/register/agent.ts
- Create: pages/register/agent.tsx

**Interfaces:**
- Consumes: `ReferralService.resolveActiveByRole(code, "head_coordinator")` + `ReferralService.ensureCode(userId)` (Task 11); `NOTIF_TYPES` `"agent_registered"` + `WhatsAppTemplates.agentWelcome(fullName, portalUrl)` (Task 11); `ActivationService.issueAndSend(userId)` existing; `PermissionMatrix.landingRoute(role)` (Task 2); User model dengan `headCoordinatorId` required kondisional untuk role agent (Task 7); `GET /api/referral/validate?kind=head_coordinator` (Task 11).
- Produces: `RegistrationService.registerAgent(input: { email; password; fullName; phone; agreementVersion; referralCode }): Promise<{ userId: string }>`; `POST /api/register/agent`; halaman `/register/agent` dengan prefill `?ref=CODE` — link rekrut koordinator (dipakai area /team Task 21).

- [ ] **Step 1: Tambah import ActivationService di lib/services/RegistrationService.ts**

Kode lama:

```ts
import { env } from "@/lib/env";
import { NotificationService } from "./NotificationService";
```

Kode baru:

```ts
import { env } from "@/lib/env";
import { ActivationService } from "./ActivationService";
import { NotificationService } from "./NotificationService";
```

- [ ] **Step 2: Tambah tipe input + method registerAgent**

Kode lama:

```ts
const COMPOSITE_PATTERN = /^tos:([^|]+)\|privacy:(.+)$/;
```

Kode baru:

```ts
type RegisterAgentInput = {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  agreementVersion: string;
  referralCode: string;
};

const COMPOSITE_PATTERN = /^tos:([^|]+)\|privacy:(.+)$/;
```

Lalu sisipkan method berikut di dalam `class RegistrationService`, tepat SEBELUM `private static async assertAgreementVersionValid`:

```ts
  static async registerAgent(input: RegisterAgentInput): Promise<{ userId: string }> {
    const email = input.email.trim().toLowerCase();

    await this.assertAgreementVersionValid(input.agreementVersion);

    const existing = await User.findOne({ email }).lean();
    if (existing) throw new Error("EMAIL_TAKEN");

    const coordinator = await ReferralService.resolveActiveByRole(
      input.referralCode,
      "head_coordinator"
    );
    if (!coordinator) throw new Error("REFERRAL_INVALID");

    const passwordHash = await bcrypt.hash(input.password, 12);

    const user = await User.create({
      email,
      passwordHash,
      fullName: input.fullName.trim(),
      phone: this.normalizePhone(input.phone),
      role: "agent",
      status: "pending_activation",
      agreementAcceptedAt: new Date(),
      agreementVersion: input.agreementVersion,
      headCoordinatorId: coordinator.userId,
    });

    await ReferralService.ensureCode(user._id);
    await ActivationService.issueAndSend(user._id);

    void NotificationService.sendWhatsApp({
      userId: user._id,
      topic: "agent_registration_welcome",
      to: user.phone,
      message: WhatsAppTemplates.agentWelcome(user.fullName, `${env.NEXTAUTH_URL}/login`),
    }).catch(() => {});

    await NotificationService.sendInApp({
      userId: coordinator.userId,
      type: "agent_registered",
      tone: "info",
      title: "Agent baru bergabung",
      body: `${user.fullName} mendaftar sebagai agent di bawah koordinasi Anda dan sedang menunggu aktivasi email.`,
      link: "/team",
    });

    return { userId: String(user._id) };
  }
```

- [ ] **Step 3: Buat pages/api/register/agent.ts**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { RegistrationService } from "@/lib/services/RegistrationService";

const RegisterAgentBody = z.object({
  email: z.string().email(),
  password: z.string().min(8).regex(/[A-Za-z]/, "must contain a letter").regex(/\d/, "must contain a digit"),
  fullName: z.string().min(2).max(120),
  phone: z.string().min(8).max(20),
  agreementVersion: z.string().min(1),
  referralCode: z.string().min(4).max(16),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const parsed = RegisterAgentBody.safeParse(req.body);
  if (!parsed.success) {
    return ApiResponse.validationError(res, parsed.error.flatten());
  }

  await Db.connect();

  try {
    const { userId } = await RegistrationService.registerAgent(parsed.data);
    ApiResponse.ok(res, { userId, redirect: "/login?check_email=1" }, 201);
  } catch (err) {
    const code = (err as Error).message;
    if (code === "EMAIL_TAKEN") {
      return ApiResponse.error(res, "EMAIL_TAKEN", "Email sudah terdaftar", 409);
    }
    if (code === "AGREEMENT_VERSION_INVALID") {
      return ApiResponse.error(res, "AGREEMENT_VERSION_INVALID", "Versi agreement tidak valid", 400);
    }
    if (code === "REFERRAL_INVALID") {
      return ApiResponse.error(
        res,
        "REFERRAL_INVALID",
        "Kode referral koordinator tidak valid atau tidak aktif",
        400,
        { fieldErrors: { referralCode: ["Kode referral koordinator tidak valid atau tidak aktif"] } }
      );
    }
    throw err;
  }
}

export default withMethod("POST", handler);
```

- [ ] **Step 4: Buat pages/register/agent.tsx**

```tsx
import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { Eye, EyeOff } from "lucide-react";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { UserStatusMachine } from "@/lib/status/machine";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Banner } from "@/components/ui/banner";
import { Reveal } from "@/components/ui/Reveal";

type AgreementDoc = { version: string; title: string; body: string };
type ActiveAgreements = { tos: AgreementDoc; privacy: AgreementDoc };

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (session?.user) {
    const destination =
      session.user.role === "user"
        ? UserStatusMachine.nextRoute(session.user.status)
        : PermissionMatrix.landingRoute(session.user.role);
    return { redirect: { destination, permanent: false } };
  }
  return { props: {} };
};

export default function RegisterAgentPage() {
  const router = useRouter();
  const [agreements, setAgreements] = useState<ActiveAgreements | null>(null);
  const [agreementLoading, setAgreementLoading] = useState(true);
  const [openModal, setOpenModal] = useState<"tos" | "privacy" | null>(null);

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    passwordConfirm: "",
    referralCode: "",
    agreed: false,
  });
  const refFromUrl =
    typeof router.query.ref === "string" ? router.query.ref.trim().toUpperCase() : null;
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);
  const [refCheck, setRefCheck] = useState<{
    state: "idle" | "checking" | "valid" | "invalid";
    ownerName: string | null;
  }>({ state: "idle", ownerName: null });

  useEffect(() => {
    if (refFromUrl) {
      setForm((s) => (s.referralCode ? s : { ...s, referralCode: refFromUrl }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refFromUrl]);

  useEffect(() => {
    fetch("/api/agreements/active")
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) setAgreements(j.data as ActiveAgreements);
      })
      .finally(() => setAgreementLoading(false));
  }, []);

  useEffect(() => {
    const code = form.referralCode.trim().toUpperCase();
    if (code.length < 4) {
      setRefCheck({ state: "idle", ownerName: null });
      return;
    }
    let cancelled = false;
    setRefCheck({ state: "checking", ownerName: null });
    const t = setTimeout(() => {
      fetch(`/api/referral/validate?code=${encodeURIComponent(code)}&kind=head_coordinator`)
        .then((r) => r.json())
        .then((j) => {
          if (cancelled) return;
          if (j.ok && j.data.valid) {
            setRefCheck({ state: "valid", ownerName: j.data.ownerName as string });
          } else {
            setRefCheck({ state: "invalid", ownerName: null });
          }
        })
        .catch(() => {
          if (!cancelled) setRefCheck({ state: "invalid", ownerName: null });
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [form.referralCode]);

  const setField = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((s) => ({ ...s, [k]: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedRef = form.referralCode.trim().toUpperCase();
    if (form.password !== form.passwordConfirm) {
      setError("Konfirmasi password tidak cocok");
      return;
    }
    if (!trimmedRef) {
      setError("Kode referral koordinator wajib diisi");
      return;
    }
    if (!form.agreed) {
      setError("Anda harus menyetujui Syarat & Ketentuan dan Kebijakan Privasi");
      return;
    }
    if (!agreements) {
      setError("Belum bisa daftar — dokumen S&K / Kebijakan Privasi belum tersedia");
      return;
    }

    setLoading(true);
    try {
      const compositeVersion = `tos:${agreements.tos.version}|privacy:${agreements.privacy.version}`;
      const res = await fetch("/api/register/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.email,
          password: form.password,
          fullName: form.fullName,
          phone: form.phone,
          agreementVersion: compositeVersion,
          referralCode: trimmedRef,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        if (json.error?.code === "REFERRAL_INVALID") {
          setRefCheck({ state: "invalid", ownerName: null });
          setError("Kode referral koordinator tidak valid atau tidak aktif. Minta kode terbaru dari koordinator Anda.");
          return;
        }
        const details = json.error?.details as
          | { fieldErrors?: Record<string, string[]>; formErrors?: string[] }
          | undefined;
        const fieldErrors = details?.fieldErrors;
        if (json.error?.code === "VALIDATION_ERROR" && fieldErrors) {
          const fieldLabels: Record<string, string> = {
            email: "Email",
            password: "Password",
            fullName: "Nama lengkap",
            phone: "No. handphone",
            agreementVersion: "Syarat & Ketentuan / Kebijakan Privasi",
            referralCode: "Kode referral koordinator",
          };
          const lines = Object.entries(fieldErrors)
            .filter(([, msgs]) => Array.isArray(msgs) && msgs.length > 0)
            .map(([field, msgs]) => `${fieldLabels[field] ?? field}: ${(msgs as string[]).join("; ")}`);
          setError(lines.length ? lines.join(" • ") : (json.error?.message ?? "Pendaftaran gagal"));
        } else {
          setError(json.error?.message ?? "Pendaftaran gagal");
        }
        return;
      }
      router.push(json.data.redirect);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout title="Daftar agent">
      <div>
        <Reveal>
          <p className="eyebrow text-slate-400">Daftar Agent</p>
          <h2 className="mt-3 text-display-sm text-navy-900">Bergabung sebagai agent</h2>
          <p className="mt-2 text-sm text-slate-500">
            Daftarkan diri Anda dengan kode referral dari koordinator Anda. Sudah punya akun?{" "}
            <Link href="/login" className="font-medium text-accent2-700 hover:underline">Masuk</Link>
          </p>
        </Reveal>
        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <Reveal index={1} className="space-y-1.5">
            <Label htmlFor="fullName">Nama lengkap</Label>
            <Input id="fullName" required value={form.fullName} onChange={(e) => setField("fullName", e.target.value)} autoComplete="name" />
          </Reveal>
          <Reveal index={2} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required value={form.email} onChange={(e) => setField("email", e.target.value)} autoComplete="email" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">No. handphone</Label>
              <Input id="phone" type="tel" required placeholder="08xxxxxxxxxx" value={form.phone} onChange={(e) => setField("phone", e.target.value)} autoComplete="tel" />
            </div>
          </Reveal>
          <Reveal index={3} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setField("password", e.target.value)}
                  autoComplete="new-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  tabIndex={-1}
                  aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-accent2-500"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="passwordConfirm">Konfirmasi password</Label>
              <div className="relative">
                <Input
                  id="passwordConfirm"
                  type={showPasswordConfirm ? "text" : "password"}
                  required
                  value={form.passwordConfirm}
                  onChange={(e) => setField("passwordConfirm", e.target.value)}
                  autoComplete="new-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPasswordConfirm((v) => !v)}
                  tabIndex={-1}
                  aria-label={showPasswordConfirm ? "Sembunyikan password" : "Lihat password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-accent2-500"
                >
                  {showPasswordConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </Reveal>
          <p className="text-xs text-slate-500">Password minimal 8 karakter, ada huruf dan angka.</p>

          <Reveal index={4} className="space-y-1.5">
            <Label htmlFor="referralCode">Kode referral koordinator</Label>
            <Input
              id="referralCode"
              required
              value={form.referralCode}
              onChange={(e) => setField("referralCode", e.target.value.toUpperCase())}
              placeholder="Masukkan kode dari koordinator Anda"
              className="font-mono uppercase"
              maxLength={16}
            />
            {refCheck.state === "checking" && (
              <p className="text-xs text-slate-500">Memeriksa kode…</p>
            )}
            {refCheck.state === "valid" && (
              <p className="text-xs font-medium text-emerald-700">
                Anda akan terdaftar di bawah koordinator: {refCheck.ownerName}
              </p>
            )}
            {refCheck.state === "invalid" && (
              <p className="text-xs text-red-600">Kode referral tidak valid atau tidak aktif.</p>
            )}
            {refFromUrl && form.referralCode === refFromUrl && refCheck.state === "idle" && (
              <p className="text-xs text-slate-500">Otomatis terisi dari undangan koordinator.</p>
            )}
          </Reveal>

          {agreementLoading ? (
            <Skeleton className="h-10 w-full" />
          ) : (
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                className="mt-0.5 accent-accent2-600"
                checked={form.agreed}
                onChange={(e) => setField("agreed", e.target.checked)}
              />
              <span>
                Saya telah membaca dan setuju pada{" "}
                <button
                  type="button"
                  className="font-medium text-accent2-700 hover:underline"
                  onClick={() => setOpenModal("tos")}
                  disabled={!agreements}
                >
                  Syarat &amp; Ketentuan
                </button>{" "}
                serta{" "}
                <button
                  type="button"
                  className="font-medium text-accent2-700 hover:underline"
                  onClick={() => setOpenModal("privacy")}
                  disabled={!agreements}
                >
                  Kebijakan Privasi GoVista
                </button>
                .
              </span>
            </label>
          )}

          {error && <Banner tone="danger">{error}</Banner>}

          <Button type="submit" variant="clay" className="w-full" disabled={loading || !agreements}>
            {loading ? "Mendaftar…" : "Daftar sebagai agent"}
          </Button>

          <p className="text-center text-xs text-slate-400">
            Setelah mendaftar, aktifkan akun lewat link yang kami kirim ke email Anda.
          </p>
        </form>
      </div>

      {openModal && agreements && (
        <AgreementModal
          doc={openModal === "tos" ? agreements.tos : agreements.privacy}
          onClose={() => setOpenModal(null)}
        />
      )}
    </AuthSplitLayout>
  );
}

function AgreementModal({ doc, onClose }: { doc: AgreementDoc; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="clay max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-3xl bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-navy-100 p-4">
          <h2 className="font-semibold text-navy-900">{doc.title}</h2>
          <Button variant="ghost" size="sm" className="rounded-xl" onClick={onClose}>
            Tutup
          </Button>
        </div>
        <div className="max-h-[65vh] overflow-y-auto whitespace-pre-wrap p-6 text-sm leading-relaxed text-slate-700">
          {doc.body}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Verifikasi type-check**

```bash
cd /Users/rahmatjulizar/Documents/Wisnu/govista && npx tsc --noEmit
```

Expected: exit 0 tanpa error.

- [ ] **Step 6: Commit**

```bash
cd /Users/rahmatjulizar/Documents/Wisnu/govista && git add lib/services/RegistrationService.ts pages/api/register/agent.ts pages/register/agent.tsx && git commit -m "Add agent registration flow with mandatory coordinator referral code

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 14: Aktivasi role-aware + landing route per role

**Files:**
- Modify: lib/services/ActivationService.ts
- Modify: pages/login.tsx
- Modify: pages/dashboard/index.tsx
- Modify: pages/index.tsx

**Interfaces:**
- Consumes: `PermissionMatrix.landingRoute(role: UserRole): string` (Task 2 — super_admin→"/admin", customer_service→"/admin/kyc", head_coordinator→"/team", agent→"/sales", user→"/dashboard"); user agent `pending_activation` hasil `registerAgent` (Task 13); `NOTIF_TYPES` sudah memuat tipe yang dibutuhkan (Task 11 — TIDAK ada penambahan enum di task ini).
- Produces: `ActivationService.consume` role-aware (agent: `pending_activation → "active"`, role lain tetap `→ "pending_onboarding"`); redirect pasca-login + SSR login + `/dashboard` non-user + link portal landing page semuanya via `PermissionMatrix.landingRoute` — perilaku dasar yang diandalkan Task 19–24.

- [ ] **Step 1: Jadikan ActivationService.consume role-aware**

Kode lama (di `lib/services/ActivationService.ts`, dalam `consume`):

```ts
    user.status = "pending_onboarding";
    await user.save();

    tokenDoc.consumedAt = new Date();
    await tokenDoc.save();

    await NotificationService.sendInApp({
      userId: user._id,
      type: "account_activated",
      tone: "success",
      title: "Akun teraktivasi",
      body: "Lanjutkan dengan KYC: upload KTP + selfie untuk mulai berlangganan.",
      link: "/onboarding",
    });

    return { userId: String(user._id) };
```

Kode baru:

```ts
    const isAgent = user.role === "agent";
    user.status = isAgent ? "active" : "pending_onboarding";
    await user.save();

    tokenDoc.consumedAt = new Date();
    await tokenDoc.save();

    await NotificationService.sendInApp({
      userId: user._id,
      type: "account_activated",
      tone: "success",
      title: isAgent ? "Akun agent aktif" : "Akun teraktivasi",
      body: isAgent
        ? "Akun Anda sudah aktif. Masuk untuk melihat link referral dan rekap penjualan Anda."
        : "Lanjutkan dengan KYC: upload KTP + selfie untuk mulai berlangganan.",
      link: isAgent ? "/sales" : "/onboarding",
    });

    return { userId: String(user._id) };
```

- [ ] **Step 2: Tambah import PermissionMatrix + UserRole di pages/login.tsx**

Kode lama:

```tsx
import { authOptions } from "@/lib/auth/options";
import { UserStatusMachine } from "@/lib/status/machine";
```

Kode baru:

```tsx
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { UserStatusMachine } from "@/lib/status/machine";
import type { UserRole } from "@/lib/db/types";
```

- [ ] **Step 3: SSR login redirect per role (sesi sudah ada)**

Kode lama:

```tsx
export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (session?.user) {
    return {
      redirect: { destination: UserStatusMachine.nextRoute(session.user.status), permanent: false },
    };
  }
  return { props: {} };
};
```

Kode baru:

```tsx
export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (session?.user) {
    const destination =
      session.user.role === "user"
        ? UserStatusMachine.nextRoute(session.user.status)
        : PermissionMatrix.landingRoute(session.user.role);
    return { redirect: { destination, permanent: false } };
  }
  return { props: {} };
};
```

- [ ] **Step 4: Redirect pasca-login via landingRoute**

Kode lama (di `handleSubmit` pages/login.tsx):

```tsx
    if (res?.ok) {
      // Resolve role from a fresh session call, then route per role.
      // Admin → /admin, user → /dashboard. Status-specific routing
      // (e.g. pending_kyc_review) is handled by /dashboard SSR guard.
      try {
        const sessionRes = await fetch("/api/auth/session");
        const session = (await sessionRes.json()) as {
          user?: { role?: "user" | "admin" };
        };
        const target = session?.user?.role === "admin" ? "/admin" : "/dashboard";
        router.push(target);
      } catch {
        router.push("/dashboard");
      }
    }
```

Kode baru:

```tsx
    if (res?.ok) {
      try {
        const sessionRes = await fetch("/api/auth/session");
        const session = (await sessionRes.json()) as {
          user?: { role?: UserRole };
        };
        router.push(PermissionMatrix.landingRoute(session?.user?.role ?? "user"));
      } catch {
        router.push("/dashboard");
      }
    }
```

- [ ] **Step 5: Redirect role non-user di pages/dashboard/index.tsx**

Kode lama (blok import, baris `requireLiveStatus`):

```tsx
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
```

Kode baru:

```tsx
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { PermissionMatrix } from "@/lib/auth/permissions";
```

Kode lama (awal `getServerSideProps`):

```tsx
  const result = await requireLiveStatus(ctx, "dashboard.read");
  if ("redirect" in result) return result;
  if (result.user.role === "admin") {
    return { redirect: { destination: "/admin", permanent: false } };
  }
```

Kode baru:

```tsx
  const result = await requireLiveStatus(ctx, "dashboard.read");
  if ("redirect" in result) return result;
  if (result.user.role !== "user") {
    return {
      redirect: {
        destination: PermissionMatrix.landingRoute(result.user.role),
        permanent: false,
      },
    };
  }
```

- [ ] **Step 6: Map path portal di pages/index.tsx via landingRoute**

Kode lama (blok import):

```tsx
import { authOptions } from "@/lib/auth/options";
import { UserStatusMachine } from "@/lib/status/machine";
```

Kode baru:

```tsx
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { UserStatusMachine } from "@/lib/status/machine";
```

Kode lama (di `getServerSideProps`):

```tsx
  if (session?.user) {
    const path =
      session.user.role === "admin"
        ? "/admin"
        : UserStatusMachine.nextRoute(session.user.status);
    viewer = { portalUrl: `${PORTAL_URL}${path}` };
  }
```

Kode baru:

```tsx
  if (session?.user) {
    const path =
      session.user.role === "user"
        ? UserStatusMachine.nextRoute(session.user.status)
        : PermissionMatrix.landingRoute(session.user.role);
    viewer = { portalUrl: `${PORTAL_URL}${path}` };
  }
```

- [ ] **Step 7: Verifikasi type-check**

```bash
cd /Users/rahmatjulizar/Documents/Wisnu/govista && npx tsc --noEmit
```

Expected: exit 0 tanpa error (khususnya tidak ada lagi pembandingan `role === "admin"` yang kini invalid terhadap union `UserRole` 5 role).

- [ ] **Step 8: Commit**

```bash
cd /Users/rahmatjulizar/Documents/Wisnu/govista && git add lib/services/ActivationService.ts pages/login.tsx pages/dashboard/index.tsx pages/index.tsx && git commit -m "Make activation role-aware and route landing destinations by role

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 15: Commission enums + model

**Files:**
- Modify: `lib/db/types.ts`
- Create: `lib/db/models/Commission.ts`
- Modify: `lib/db/models/index.ts`

**Interfaces:**
- Consumes: —
- Produces: `COMMISSION_BENEFICIARY_TYPES`, `type CommissionBeneficiaryType`, `COMMISSION_STATUSES`, `type CommissionStatus` (from `@/lib/db/types`); `Commission` model (collection `commission`) with `ICommission`; unique compound index `{ purchaseId, beneficiaryType }`. Consumed by Tasks 16, 17, 18, 23, 24.

- [ ] **Step 1: Add commission enums to `lib/db/types.ts`**

Append after `AGREEMENT_KINDS`:

```ts
export const COMMISSION_BENEFICIARY_TYPES = ["developer", "head_coordinator"] as const;
export type CommissionBeneficiaryType = (typeof COMMISSION_BENEFICIARY_TYPES)[number];

export const COMMISSION_STATUSES = ["pending", "approved", "paid", "cancelled"] as const;
export type CommissionStatus = (typeof COMMISSION_STATUSES)[number];
```

- [ ] **Step 2: Create `lib/db/models/Commission.ts`**

```ts
import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";
import {
  COMMISSION_BENEFICIARY_TYPES,
  COMMISSION_STATUSES,
  type CommissionBeneficiaryType,
  type CommissionStatus,
} from "@/lib/db/types";

export interface ICommission {
  purchaseId: mongoose.Types.ObjectId;
  beneficiaryType: CommissionBeneficiaryType;
  beneficiaryUserId?: mongoose.Types.ObjectId;
  buyerUserId: mongoose.Types.ObjectId;
  agentId?: mongoose.Types.ObjectId;
  packageSnapshot: { name: string; type: string; price: number };
  grossAmount: number;
  ppnAmount: number;
  baseAmount: number;
  pct: number;
  amount: number;
  status: CommissionStatus;
  approvedAt?: Date;
  paidAt?: Date;
  paymentRef?: string;
  cancelledAt?: Date;
  cancelledBy?: mongoose.Types.ObjectId;
  cancelReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type CommissionDoc = HydratedDocument<ICommission>;

const CommissionSchema = new Schema<ICommission>(
  {
    purchaseId: { type: Schema.Types.ObjectId, ref: "Purchase", required: true },
    beneficiaryType: { type: String, enum: COMMISSION_BENEFICIARY_TYPES, required: true },
    beneficiaryUserId: { type: Schema.Types.ObjectId, ref: "User" },
    buyerUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    agentId: { type: Schema.Types.ObjectId, ref: "User" },
    packageSnapshot: {
      name: { type: String, required: true },
      type: { type: String, required: true },
      price: { type: Number, required: true },
    },
    grossAmount: { type: Number, required: true },
    ppnAmount: { type: Number, required: true },
    baseAmount: { type: Number, required: true },
    pct: { type: Number, required: true, min: 0, max: 100 },
    amount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: COMMISSION_STATUSES, default: "pending", required: true },
    approvedAt: Date,
    paidAt: Date,
    paymentRef: String,
    cancelledAt: Date,
    cancelledBy: { type: Schema.Types.ObjectId, ref: "User" },
    cancelReason: String,
  },
  { timestamps: true, collection: "commission" }
);

CommissionSchema.index({ purchaseId: 1, beneficiaryType: 1 }, { unique: true });
CommissionSchema.index({ beneficiaryUserId: 1, status: 1 });
CommissionSchema.index({ status: 1, paidAt: -1 });

export const Commission: Model<ICommission> =
  (mongoose.models.Commission as Model<ICommission>) ??
  mongoose.model<ICommission>("Commission", CommissionSchema);
```

- [ ] **Step 3: Re-export from `lib/db/models/index.ts`**

Add after the `AffiliateCommission` export block:

```ts
export { Commission } from "./Commission";
export type { ICommission, CommissionDoc } from "./Commission";
export {
  COMMISSION_BENEFICIARY_TYPES,
  COMMISSION_STATUSES,
} from "@/lib/db/types";
export type { CommissionBeneficiaryType, CommissionStatus } from "@/lib/db/types";
```

- [ ] **Step 4: Verify type-check**

Run: `npx tsc --noEmit`
Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add lib/db/types.ts lib/db/models/Commission.ts lib/db/models/index.ts && git commit -m "Add Commission model and enums

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 16: CommissionService + paid-purchase hook

**Files:**
- Modify: `lib/db/models/AuditLog.ts`
- Create: `lib/services/CommissionService.ts`
- Modify: `lib/services/PurchaseService.ts`
- Test: `tests/commission-calc.test.ts`

**Interfaces:**
- Consumes: `Commission` model (Task 15); `PpnCalculator.backOut` (Task 3); `Purchase.attribution` + `Purchase.taxes` (Task 9); `ServicePackage.headCoordinatorCommissionPct` + `developerCommissionPct` (Task 8); `NOTIF_TYPES` `"commission_earned"` (Task 11).
- Produces: `CommissionService.computeAmount(baseAmount, pct): number`; `CommissionService.createFromPurchase(purchaseId): Promise<void>`; `CommissionService.approve/markPaid/cancel/reconcile`; `AUDIT_ACTIONS` += 6 actions. Consumed by Tasks 17, 18.

- [ ] **Step 1: Extend `AUDIT_ACTIONS`**

In `lib/db/models/AuditLog.ts`, replace:

```ts
  "purchase.approve_manual",
  "purchase.reject_manual",
] as const;
```

with:

```ts
  "purchase.approve_manual",
  "purchase.reject_manual",
  "role.change",
  "user.staff_create",
  "agent.transfer",
  "commission.approve",
  "commission.mark_paid",
  "commission.cancel",
] as const;
```

- [ ] **Step 2: Write the failing calc test**

Create `tests/commission-calc.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { CommissionService } from "../lib/services/CommissionService";

describe("CommissionService.computeAmount", () => {
  it("computes 5% of a 900,901 nett base", () => {
    expect(CommissionService.computeAmount(900_901, 5)).toBe(45_045);
  });

  it("returns 0 for a 0% pct", () => {
    expect(CommissionService.computeAmount(900_901, 0)).toBe(0);
  });

  it("rounds to the nearest rupiah", () => {
    expect(CommissionService.computeAmount(333_333, 3)).toBe(Math.round((333_333 * 3) / 100));
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `npm run test -- tests/commission-calc.test.ts`
Expected: FAIL — cannot resolve `../lib/services/CommissionService`.

- [ ] **Step 4: Create `lib/services/CommissionService.ts`**

```ts
import type { Types } from "mongoose";
import { Commission, Purchase, ServicePackage, User, AuditLog } from "@/lib/db/models";
import type { CommissionBeneficiaryType } from "@/lib/db/types";
import { PpnCalculator } from "@/lib/finance/ppn";
import { SystemConfigService } from "./SystemConfigService";
import { NotificationService } from "./NotificationService";

const formatIDR = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);

export class CommissionService {
  static computeAmount(baseAmount: number, pct: number): number {
    return Math.round((baseAmount * pct) / 100);
  }

  static async createFromPurchase(purchaseId: Types.ObjectId | string): Promise<void> {
    const purchase = await Purchase.findById(purchaseId);
    if (!purchase || purchase.status !== "paid") return;

    const pkg = await ServicePackage.findById(purchase.packageId).lean();
    if (!pkg) return;

    const ppnPct = (await SystemConfigService.get<number>("tax.ppn_pct")) ?? 11;
    const baseAmount =
      purchase.taxes?.nettAmount ?? PpnCalculator.backOut(purchase.amount, ppnPct).nettAmount;
    const ppnAmount =
      purchase.taxes?.ppnAmount ?? PpnCalculator.backOut(purchase.amount, ppnPct).ppnAmount;

    const devPct = pkg.developerCommissionPct ?? 0;
    if (devPct > 0) {
      await this.createRow(purchase, pkg, baseAmount, ppnAmount, "developer", undefined, devPct);
    }

    const hcId = purchase.attribution?.headCoordinatorId;
    const hcPct = pkg.headCoordinatorCommissionPct ?? 0;
    if (hcId && hcPct > 0) {
      await this.createRow(purchase, pkg, baseAmount, ppnAmount, "head_coordinator", hcId, hcPct);
    }
  }

  private static async createRow(
    purchase: { _id: Types.ObjectId; userId: Types.ObjectId; amount: number; attribution?: { agentId?: Types.ObjectId }; packageSnapshot: { name: string; type: string; price: number } },
    pkg: { name: string; type: string; price: number },
    baseAmount: number,
    ppnAmount: number,
    beneficiaryType: CommissionBeneficiaryType,
    beneficiaryUserId: Types.ObjectId | undefined,
    pct: number
  ): Promise<void> {
    const amount = this.computeAmount(baseAmount, pct);
    if (amount <= 0) return;

    try {
      await Commission.create({
        purchaseId: purchase._id,
        beneficiaryType,
        beneficiaryUserId,
        buyerUserId: purchase.userId,
        agentId: purchase.attribution?.agentId,
        packageSnapshot: {
          name: purchase.packageSnapshot.name,
          type: purchase.packageSnapshot.type,
          price: purchase.packageSnapshot.price,
        },
        grossAmount: purchase.amount,
        ppnAmount,
        baseAmount,
        pct,
        amount,
        status: "pending",
      });

      if (beneficiaryType === "head_coordinator" && beneficiaryUserId) {
        await NotificationService.sendInApp({
          userId: beneficiaryUserId,
          type: "commission_earned",
          tone: "info",
          title: "Komisi baru",
          body: `${formatIDR(amount)} dari ${purchase.packageSnapshot.name} (menunggu persetujuan).`,
          link: "/team/commissions",
        });
      }
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
    }
  }

  static async approve(id: string, actor: { id: string; email: string }): Promise<void> {
    const comm = await Commission.findById(id);
    if (!comm) throw new Error("COMMISSION_NOT_FOUND");
    if (comm.status !== "pending") throw new Error(`STATUS_NOT_PENDING:${comm.status}`);
    comm.status = "approved";
    comm.approvedAt = new Date();
    await comm.save();
    await AuditLog.create({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "commission.approve",
      metadata: { commissionId: id },
    });
  }

  static async markPaid(id: string, actor: { id: string; email: string }, paymentRef: string): Promise<void> {
    const comm = await Commission.findById(id);
    if (!comm) throw new Error("COMMISSION_NOT_FOUND");
    if (comm.status !== "approved") throw new Error(`STATUS_NOT_APPROVED:${comm.status}`);
    comm.status = "paid";
    comm.paidAt = new Date();
    comm.paymentRef = paymentRef;
    await comm.save();
    await AuditLog.create({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "commission.mark_paid",
      metadata: { commissionId: id, paymentRef },
    });
    if (comm.beneficiaryType === "head_coordinator" && comm.beneficiaryUserId) {
      await NotificationService.sendInApp({
        userId: comm.beneficiaryUserId,
        type: "commission_paid",
        tone: "success",
        title: "Komisi dibayar",
        body: `${formatIDR(comm.amount)} telah dikirim. Ref: ${paymentRef}`,
        link: "/team/commissions",
      });
    }
  }

  static async cancel(id: string, actor: { id: string; email: string }, reason: string): Promise<void> {
    const comm = await Commission.findById(id);
    if (!comm) throw new Error("COMMISSION_NOT_FOUND");
    if (comm.status === "paid") throw new Error("ALREADY_PAID");
    comm.status = "cancelled";
    comm.cancelledAt = new Date();
    comm.cancelledBy = actor.id as unknown as Types.ObjectId;
    comm.cancelReason = reason;
    await comm.save();
    await AuditLog.create({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "commission.cancel",
      metadata: { commissionId: id, reason },
    });
  }

  static async reconcile(): Promise<{ created: number }> {
    const since = new Date(Date.now() - 90 * 24 * 3600 * 1000);
    const purchases = await Purchase.find({ status: "paid", paidAt: { $gte: since } })
      .select("_id")
      .lean();
    let created = 0;
    for (const p of purchases) {
      const before = await Commission.countDocuments({ purchaseId: p._id });
      await this.createFromPurchase(p._id as Types.ObjectId);
      const after = await Commission.countDocuments({ purchaseId: p._id });
      created += after - before;
    }
    return { created };
  }
}
```

- [ ] **Step 5: Run the calc test to verify it passes**

Run: `npm run test -- tests/commission-calc.test.ts`
Expected: PASS.

- [ ] **Step 6: Swap the paid hook in `PurchaseService.fulfillPaidPurchase`**

In `lib/services/PurchaseService.ts`, replace:

```ts
    // Affiliate commission (best-effort, idempotent on purchaseId)
    try {
      const { AffiliateService } = await import("./AffiliateService");
      await AffiliateService.createCommissionFromPurchase(purchase);
    } catch (e) {
      console.error("[purchase] affiliate hook failed:", (e as Error).message);
    }
```

with:

```ts
    try {
      const { CommissionService } = await import("./CommissionService");
      await CommissionService.createFromPurchase(purchase._id);
    } catch (e) {
      console.error("[purchase] commission hook failed:", (e as Error).message);
    }
```

- [ ] **Step 7: Verify type-check + tests**

Run: `npx tsc --noEmit`
Expected: exit 0.

Run: `npm run test`
Expected: all tests pass.

- [ ] **Step 8: Commit**

```bash
git add lib/db/models/AuditLog.ts lib/services/CommissionService.ts lib/services/PurchaseService.ts tests/commission-calc.test.ts && git commit -m "Add CommissionService and wire it into the paid-purchase hook

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 17: Sweep reconcile for missing commissions

**Files:**
- Modify: `pages/api/cron/sweep.ts`
- Modify: `pages/api/admin/sweep.ts`

**Interfaces:**
- Consumes: `CommissionService.reconcile(): Promise<{ created: number }>` (Task 16).
- Produces: both sweep endpoints run commission reconcile and include `commissionsCreated` in their JSON response.

- [ ] **Step 1: Inspect the two sweep endpoints**

Run: `sed -n '1,80p' pages/api/cron/sweep.ts pages/api/admin/sweep.ts`
Identify where each builds its result object (both currently call `PurchaseService.sweepExpired()` or similar and return a summary).

- [ ] **Step 2: Add the reconcile call in `pages/api/cron/sweep.ts`**

Import at the top:

```ts
import { CommissionService } from "@/lib/services/CommissionService";
```

After the existing sweep work and before the response is sent, add:

```ts
  const commission = await CommissionService.reconcile();
```

Then include `commissionsCreated: commission.created` in the JSON result object that the handler returns.

- [ ] **Step 3: Add the same to `pages/api/admin/sweep.ts`**

Apply the identical import + call + `commissionsCreated: commission.created` addition to the admin sweep handler.

- [ ] **Step 4: Verify type-check**

Run: `npx tsc --noEmit`
Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add pages/api/cron/sweep.ts pages/api/admin/sweep.ts && git commit -m "Reconcile missing commissions during sweep

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 18: Admin commission ledger (API + page)

**Files:**
- Create: `pages/api/admin/commissions/index.ts`
- Create: `pages/api/admin/commissions/[id]/approve.ts`
- Create: `pages/api/admin/commissions/[id]/mark-paid.ts`
- Create: `pages/api/admin/commissions/[id]/cancel.ts`
- Create: `pages/admin/commissions/index.tsx`

**Interfaces:**
- Consumes: `CommissionService.approve/markPaid/cancel` (Task 16); `AuthGuards.withPermission("commissions.manage")` (Task 4); `PageGuards.requirePermission` (Task 4); `Commission` model (Task 15); `withDashboardLayout` reading `viewerRole` (Task 19).
- Produces: `/admin/commissions` ledger with approve / mark-paid / cancel. Sidebar entry added in Task 19.

- [ ] **Step 1: Create `pages/api/admin/commissions/index.ts`**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Commission } from "@/lib/db/models";

const Query = z.object({
  status: z.enum(["pending", "approved", "paid", "cancelled", "all"]).default("pending"),
  beneficiaryType: z.enum(["developer", "head_coordinator", "all"]).default("all"),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const parsed = Query.safeParse(req.query);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  await Db.connect();
  const filter: Record<string, unknown> = {};
  if (parsed.data.status !== "all") filter.status = parsed.data.status;
  if (parsed.data.beneficiaryType !== "all") filter.beneficiaryType = parsed.data.beneficiaryType;

  const rows = await Commission.find(filter)
    .sort({ createdAt: -1 })
    .limit(200)
    .populate("beneficiaryUserId", "fullName email")
    .populate("buyerUserId", "fullName email")
    .lean();

  ApiResponse.ok(res, {
    items: rows.map((r) => ({
      id: String(r._id),
      beneficiaryType: r.beneficiaryType,
      beneficiaryName:
        r.beneficiaryType === "developer"
          ? "Developer"
          : (r.beneficiaryUserId as unknown as { fullName?: string })?.fullName ?? "—",
      buyerName: (r.buyerUserId as unknown as { fullName?: string })?.fullName ?? "—",
      packageName: r.packageSnapshot.name,
      pct: r.pct,
      baseAmount: r.baseAmount,
      amount: r.amount,
      status: r.status,
      createdAt: r.createdAt,
      paymentRef: r.paymentRef ?? null,
    })),
  });
}

export default withMethod("GET", AuthGuards.withPermission("commissions.manage", handler));
```

- [ ] **Step 2: Create `pages/api/admin/commissions/[id]/approve.ts`**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { CommissionService } from "@/lib/services/CommissionService";

export default withMethod(
  "POST",
  AuthGuards.withPermission("commissions.manage", async (req: NextApiRequest, res: NextApiResponse, session) => {
    await Db.connect();
    try {
      await CommissionService.approve(String(req.query.id), {
        id: session.user.id,
        email: session.user.email ?? "",
      });
      ApiResponse.ok(res, { done: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "COMMISSION_NOT_FOUND") return ApiResponse.error(res, code, "Komisi tidak ditemukan", 404);
      if (code.startsWith("STATUS_NOT_PENDING")) return ApiResponse.error(res, "STATUS_NOT_PENDING", "Komisi tidak dalam status menunggu", 409);
      throw err;
    }
  })
);
```

- [ ] **Step 3: Create `pages/api/admin/commissions/[id]/mark-paid.ts`**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { CommissionService } from "@/lib/services/CommissionService";

const Body = z.object({ paymentRef: z.string().min(1).max(120) });

export default withMethod(
  "POST",
  AuthGuards.withPermission("commissions.manage", async (req: NextApiRequest, res: NextApiResponse, session) => {
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    await Db.connect();
    try {
      await CommissionService.markPaid(String(req.query.id), { id: session.user.id, email: session.user.email ?? "" }, parsed.data.paymentRef);
      ApiResponse.ok(res, { done: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "COMMISSION_NOT_FOUND") return ApiResponse.error(res, code, "Komisi tidak ditemukan", 404);
      if (code.startsWith("STATUS_NOT_APPROVED")) return ApiResponse.error(res, "STATUS_NOT_APPROVED", "Komisi belum disetujui", 409);
      throw err;
    }
  })
);
```

- [ ] **Step 4: Create `pages/api/admin/commissions/[id]/cancel.ts`**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { CommissionService } from "@/lib/services/CommissionService";

const Body = z.object({ reason: z.string().min(1).max(300) });

export default withMethod(
  "POST",
  AuthGuards.withPermission("commissions.manage", async (req: NextApiRequest, res: NextApiResponse, session) => {
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    await Db.connect();
    try {
      await CommissionService.cancel(String(req.query.id), { id: session.user.id, email: session.user.email ?? "" }, parsed.data.reason);
      ApiResponse.ok(res, { done: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "COMMISSION_NOT_FOUND") return ApiResponse.error(res, code, "Komisi tidak ditemukan", 404);
      if (code === "ALREADY_PAID") return ApiResponse.error(res, code, "Komisi sudah dibayar", 409);
      throw err;
    }
  })
);
```

- [ ] **Step 5: Create `pages/admin/commissions/index.tsx`**

```tsx
import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import type { UserRole } from "@/lib/db/types";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import toast from "react-hot-toast";

type Row = {
  id: string;
  beneficiaryType: "developer" | "head_coordinator";
  beneficiaryName: string;
  buyerName: string;
  packageName: string;
  pct: number;
  baseAmount: number;
  amount: number;
  status: "pending" | "approved" | "paid" | "cancelled";
  createdAt: string;
  paymentRef: string | null;
};

const STATUS_TABS = ["pending", "approved", "paid", "cancelled", "all"] as const;
const idr = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "commissions.manage");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName, viewerRole: result.viewer.role } };
};

function CommissionsPage() {
  const confirm = useConfirm();
  const [status, setStatus] = useState<(typeof STATUS_TABS)[number]>("pending");
  const [rows, setRows] = useState<Row[] | null>(null);

  const load = () => {
    setRows(null);
    fetch(`/api/admin/commissions?status=${status}&beneficiaryType=all`)
      .then((r) => r.json())
      .then((j) => setRows(j.ok ? (j.data.items as Row[]) : []));
  };

  useEffect(load, [status]);

  const act = async (id: string, kind: "approve" | "mark-paid" | "cancel") => {
    let body: unknown = undefined;
    if (kind === "mark-paid") {
      const ref = window.prompt("Nomor referensi pembayaran:");
      if (!ref) return;
      body = { paymentRef: ref };
    }
    if (kind === "cancel") {
      const reason = window.prompt("Alasan pembatalan:");
      if (!reason) return;
      body = { reason };
    }
    if (kind === "approve") {
      const ok = await confirm({ title: "Setujui komisi?", description: "Komisi akan berpindah ke status disetujui." });
      if (!ok) return;
    }
    const res = await fetch(`/api/admin/commissions/${id}/${kind}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await res.json();
    if (j.ok) {
      toast.success("Berhasil");
      load();
    } else {
      toast.error(j.error?.message ?? "Gagal");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((t) => (
          <button
            key={t}
            onClick={() => setStatus(t)}
            className={`rounded-xl px-3 py-1.5 text-sm font-medium transition ${status === t ? "clay-navy text-white" : "bg-white/70 text-slate-600 hover:text-navy-900"}`}
          >
            {t === "all" ? "Semua" : t === "pending" ? "Menunggu" : t === "approved" ? "Disetujui" : t === "paid" ? "Dibayar" : "Dibatalkan"}
          </button>
        ))}
      </div>

      <Card variant="glass" className="overflow-x-auto p-0">
        {rows === null ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">Tidak ada komisi pada status ini.</p>
        ) : (
          <table className="w-full min-w-[820px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Pembeli</th>
                <th className="px-4 py-3">Paket</th>
                <th className="px-4 py-3">Pihak</th>
                <th className="px-4 py-3 text-right">%</th>
                <th className="px-4 py-3 text-right">Dasar (nett)</th>
                <th className="px-4 py-3 text-right">Nominal</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-white/60">
                  <td className="px-4 py-3 text-slate-500">{new Date(r.createdAt).toLocaleDateString("id-ID")}</td>
                  <td className="px-4 py-3">{r.buyerName}</td>
                  <td className="px-4 py-3">{r.packageName}</td>
                  <td className="px-4 py-3">
                    <Badge tone={r.beneficiaryType === "developer" ? "violet" : "blue"}>
                      {r.beneficiaryType === "developer" ? "Developer" : r.beneficiaryName}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right">{r.pct}%</td>
                  <td className="px-4 py-3 text-right">{idr(r.baseAmount)}</td>
                  <td className="px-4 py-3 text-right font-semibold">{idr(r.amount)}</td>
                  <td className="px-4 py-3">{r.status}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1.5">
                      {r.status === "pending" && <Button size="sm" variant="clay" onClick={() => act(r.id, "approve")}>Setujui</Button>}
                      {r.status === "approved" && <Button size="sm" variant="clay" onClick={() => act(r.id, "mark-paid")}>Tandai dibayar</Button>}
                      {r.status !== "paid" && r.status !== "cancelled" && <Button size="sm" variant="ghost" onClick={() => act(r.id, "cancel")}>Batal</Button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

CommissionsPage.getLayout = withDashboardLayout("Komisi");
export default CommissionsPage;
```

Note: if `Badge` has no `violet`/`blue` tone, use two available tones from the existing `Badge` component (check `components/ui/badge.tsx` in Step 6 and pick two distinct tones).

- [ ] **Step 6: Verify tones + type-check + build**

Run: `grep -n "tone" components/ui/badge.tsx | head`
Adjust the two `Badge tone=` values in Step 5 to real tones if needed.

Run: `npx tsc --noEmit`
Expected: exit 0.

Run: `npm run build`
Expected: build succeeds.

- [ ] **Step 7: Commit**

```bash
git add pages/api/admin/commissions pages/admin/commissions && git commit -m "Add admin commission ledger with approve, mark-paid, and cancel

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 19: Role-aware sidebar + layout viewer role

**Files:**
- Modify: `components/dashboard/Sidebar.tsx`
- Modify: `lib/withDashboardLayout.tsx`

**Interfaces:**
- Consumes: `UserRole` (Task 2); pages pass `viewerRole` prop (Tasks 6, 18, 20, 21, 22).
- Produces: `Sidebar` renders per-role nav via `ROLE_GROUPS`; `withDashboardLayout(title, role?)` reads `viewerRole` from page props, falling back to the `role` argument.

- [ ] **Step 1: Import the commission + role icons**

In `components/dashboard/Sidebar.tsx`, add `HandCoins` and `UserCog` to the `lucide-react` import list (keep the rest).

- [ ] **Step 2: Change the `UserRole` import to the client-safe path**

Replace:

```ts
import type { UserRole } from "@/lib/db/models";
```

with:

```ts
import type { UserRole } from "@/lib/db/types";
```

- [ ] **Step 3: Remove the Afiliasi entry from `USER_GROUPS`**

In `USER_GROUPS`, delete the line:

```ts
      { label: "Afiliasi", href: "/dashboard/affiliate", icon: Share2 },
```

- [ ] **Step 4: Replace `ADMIN_GROUPS` selection with `ROLE_GROUPS`**

Rename the existing `ADMIN_GROUPS` const to `SUPER_ADMIN_GROUPS`, then inside it: delete the `{ label: "Afiliasi", href: "/admin/affiliates", icon: Share2 }` line; rename the group label `"Trading & IB"` to `"Komisi & IB"` and add a Komisi entry at the top of that group's items; add a "Role & Staf" entry to the `"Sistem"` group. The Komisi entry:

```ts
      { label: "Komisi", href: "/admin/commissions", icon: HandCoins },
```

The Role & Staf entry (first item of the Sistem group):

```ts
      { label: "Role & Staf", href: "/admin/roles", icon: UserCog },
```

Then add the other role groups and the lookup map, right after `SUPER_ADMIN_GROUPS`:

```ts
const CS_GROUPS: NavGroup[] = [
  {
    label: "Operasional",
    items: [
      { label: "Review KYC", href: "/admin/kyc", icon: ShieldCheck },
      { label: "Pembelian", href: "/admin/purchases", icon: Receipt },
      { label: "Pengguna", href: "/admin/users", icon: Users },
    ],
  },
];

const COORDINATOR_GROUPS: NavGroup[] = [
  {
    label: "Tim",
    items: [
      { label: "Ringkasan", href: "/team", icon: Home },
      { label: "Agent Saya", href: "/team/agents", icon: Users },
      { label: "Klien", href: "/team/users", icon: UserCircle },
      { label: "Penjualan", href: "/team/sales", icon: BarChart3 },
      { label: "Komisi Saya", href: "/team/commissions", icon: HandCoins },
    ],
  },
];

const AGENT_GROUPS: NavGroup[] = [
  {
    label: "Sales",
    items: [
      { label: "Ringkasan", href: "/sales", icon: Home },
      { label: "Klien Saya", href: "/sales/clients", icon: Users },
    ],
  },
];

const ROLE_GROUPS: Record<UserRole, NavGroup[]> = {
  user: USER_GROUPS,
  super_admin: SUPER_ADMIN_GROUPS,
  customer_service: CS_GROUPS,
  head_coordinator: COORDINATOR_GROUPS,
  agent: AGENT_GROUPS,
};
```

- [ ] **Step 5: Select the group by role and fix the two `role === "admin"` literals**

Replace:

```ts
  const groups = role === "admin" ? ADMIN_GROUPS : USER_GROUPS;
```

with:

```ts
  const groups = ROLE_GROUPS[role] ?? USER_GROUPS;
```

Replace the logo link target:

```tsx
          <Link href={role === "admin" ? "/admin" : "/dashboard"} className="transition-opacity hover:opacity-80">
```

with:

```tsx
          <Link href={groups[0]?.items[0]?.href ?? "/dashboard"} className="transition-opacity hover:opacity-80">
```

Replace the footer subtitle:

```tsx
                {role === "admin" ? "Admin console" : "Klien Vistamaju"}
```

with:

```tsx
                {ROLE_LABEL[role] ?? "Pengguna"}
```

And add near the top of the file (after the `NavItem` type):

```ts
const ROLE_LABEL: Record<UserRole, string> = {
  user: "Klien Vistamaju",
  super_admin: "Admin console",
  customer_service: "Customer Service",
  head_coordinator: "Koordinator Sales",
  agent: "Agent",
};
```

Also update the active-route base check so `/admin` and `/team` and `/sales` roots match exactly:

```ts
  const isActive = (href: string) => {
    if (["/dashboard", "/admin", "/team", "/sales"].includes(href)) return router.pathname === href;
    return router.pathname.startsWith(href);
  };
```

- [ ] **Step 6: Make `withDashboardLayout` read `viewerRole` from props**

In `lib/withDashboardLayout.tsx`, where it reads the role, prefer the page prop. Find where it currently derives `role` (the second argument) and where it passes props to `DashboardLayout`. Change so the layout uses `pageProps.viewerRole ?? role`:

```tsx
export function withDashboardLayout(title: string, role: UserRole = "user") {
  return function getLayout(page: React.ReactElement) {
    const props = (page.props ?? {}) as { email?: string; name?: string; viewerRole?: UserRole };
    return (
      <DashboardLayout title={title} role={props.viewerRole ?? role} email={props.email} name={props.name}>
        {page}
      </DashboardLayout>
    );
  };
}
```

Ensure `UserRole` is imported from `@/lib/db/types` in that file.

- [ ] **Step 7: Verify type-check + build**

Run: `npx tsc --noEmit`
Expected: exit 0.

Run: `npm run build`
Expected: build succeeds.

- [ ] **Step 8: Commit**

```bash
git add components/dashboard/Sidebar.tsx lib/withDashboardLayout.tsx && git commit -m "Render role-aware sidebar and read viewer role from page props

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 20: Role management (service + API + page)

**Files:**
- Modify: `lib/services/UserAdminService.ts`
- Create: `pages/api/admin/roles/index.ts`
- Create: `pages/api/admin/roles/staff.ts`
- Create: `pages/api/admin/roles/[userId]/role.ts`
- Create: `pages/api/admin/roles/[userId]/transfer.ts`
- Create: `pages/admin/roles/index.tsx`

**Interfaces:**
- Consumes: `AuthGuards.withPermission("roles.manage")` (Task 4); `PageGuards.requirePermission` (Task 4); `ReferralService.ensureCode` (Task 11); `AUDIT_ACTIONS` `role.change`/`user.staff_create`/`agent.transfer` (Task 16); `User.headCoordinatorId` (Task 7).
- Produces: `UserAdminService.createStaff(input, actor)`, `UserAdminService.changeRole(userId, role, actor, opts?)`, `UserAdminService.transferAgent(userId, headCoordinatorId, actor)`; `/admin/roles` page.

- [ ] **Step 1: Read the existing temp-password + email pattern**

Run: `grep -n "reset_password\|tempPassword\|randomBytes\|generateTemp\|sendEmail\|EmailTemplates" lib/services/UserAdminService.ts`
Use whatever temp-password generator and email-send call the existing `reset password` action uses. The methods below assume a private `this.generateTempPassword(): string` and the notification pattern already present; if the generator has a different name, reuse it verbatim.

- [ ] **Step 2: Add `createStaff`, `changeRole`, `transferAgent` to `UserAdminService`**

Add these imports if missing at the top of `lib/services/UserAdminService.ts`:

```ts
import bcrypt from "bcryptjs";
import { ReferralService } from "./ReferralService";
import type { UserRole } from "@/lib/db/types";
```

Add these static methods inside `class UserAdminService`:

```ts
  static async createStaff(
    input: { fullName: string; email: string; phone: string; role: "customer_service" | "head_coordinator" },
    actor: { id: string; email: string }
  ): Promise<{ userId: string; tempPassword: string }> {
    const email = input.email.trim().toLowerCase();
    const existing = await User.findOne({ email }).lean();
    if (existing) throw new Error("EMAIL_TAKEN");

    const tempPassword = this.generateTempPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 12);

    const user = await User.create({
      email,
      passwordHash,
      fullName: input.fullName.trim(),
      phone: input.phone.trim(),
      role: input.role,
      status: "active",
    });

    if (input.role === "head_coordinator") {
      await ReferralService.ensureCode(user._id);
    }

    await AuditLog.create({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "user.staff_create",
      targetUserId: user._id,
      metadata: { role: input.role },
    });

    await NotificationService.sendEmail({
      userId: user._id,
      topic: "staff_invite",
      to: user.email,
      subject: "Akun staf govista Anda",
      html: `<p>Halo ${user.fullName},</p><p>Akun Anda telah dibuat. Email: <b>${user.email}</b>, password sementara: <b>${tempPassword}</b>. Silakan masuk dan ganti password Anda.</p>`,
    });

    return { userId: String(user._id), tempPassword };
  }

  static async changeRole(
    userId: string,
    role: UserRole,
    actor: { id: string; email: string },
    opts?: { headCoordinatorId?: string }
  ): Promise<void> {
    const user = await User.findById(userId);
    if (!user) throw new Error("USER_NOT_FOUND");

    if (user.role === "super_admin" && role !== "super_admin") {
      const supers = await User.countDocuments({ role: "super_admin" });
      if (supers <= 1) throw new Error("LAST_SUPER_ADMIN");
    }

    if (role === "agent") {
      if (!opts?.headCoordinatorId) throw new Error("HEAD_COORDINATOR_REQUIRED");
      const hc = await User.findOne({ _id: opts.headCoordinatorId, role: "head_coordinator", status: "active" }).lean();
      if (!hc) throw new Error("HEAD_COORDINATOR_INVALID");
      user.headCoordinatorId = hc._id;
    } else {
      user.headCoordinatorId = undefined;
    }

    if ((role === "agent" || role === "head_coordinator") && !user.referralCode) {
      const code = await ReferralService.generateCode();
      user.referralCode = code;
    }

    const from = user.role;
    user.role = role;
    await user.save();

    await AuditLog.create({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "role.change",
      targetUserId: user._id,
      metadata: { from, to: role },
    });
  }

  static async transferAgent(
    userId: string,
    headCoordinatorId: string,
    actor: { id: string; email: string }
  ): Promise<void> {
    const agent = await User.findOne({ _id: userId, role: "agent" });
    if (!agent) throw new Error("AGENT_NOT_FOUND");
    const hc = await User.findOne({ _id: headCoordinatorId, role: "head_coordinator", status: "active" }).lean();
    if (!hc) throw new Error("HEAD_COORDINATOR_INVALID");

    const from = agent.headCoordinatorId;
    agent.headCoordinatorId = hc._id;
    await agent.save();

    await AuditLog.create({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "agent.transfer",
      targetUserId: agent._id,
      metadata: { from: from ? String(from) : null, to: headCoordinatorId },
    });
  }
```

If `AuditLog` and `NotificationService` are not already imported in the file, add them. If `this.generateTempPassword` does not exist, add a private helper mirroring the reset-password one (found in Step 1).

- [ ] **Step 3: Create `pages/api/admin/roles/index.ts` (staff list)**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { User } from "@/lib/db/models";

const Query = z.object({
  role: z.enum(["agent", "head_coordinator", "customer_service", "super_admin", "all"]).default("all"),
  q: z.string().optional(),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const parsed = Query.safeParse(req.query);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
  await Db.connect();

  const filter: Record<string, unknown> = { role: { $in: ["agent", "head_coordinator", "customer_service", "super_admin"] } };
  if (parsed.data.role !== "all") filter.role = parsed.data.role;
  if (parsed.data.q) {
    filter.$or = [
      { fullName: { $regex: parsed.data.q, $options: "i" } },
      { email: { $regex: parsed.data.q, $options: "i" } },
    ];
  }

  const rows = await User.find(filter)
    .select("fullName email role status headCoordinatorId referralCode createdAt")
    .sort({ createdAt: -1 })
    .limit(500)
    .populate("headCoordinatorId", "fullName")
    .lean();

  const coordinators = await User.find({ role: "head_coordinator", status: "active" })
    .select("fullName")
    .lean();

  ApiResponse.ok(res, {
    items: rows.map((u) => ({
      id: String(u._id),
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      status: u.status,
      referralCode: u.referralCode ?? null,
      coordinatorName: (u.headCoordinatorId as unknown as { fullName?: string })?.fullName ?? null,
      createdAt: u.createdAt,
    })),
    coordinators: coordinators.map((c) => ({ id: String(c._id), fullName: c.fullName })),
  });
}

export default withMethod("GET", AuthGuards.withPermission("roles.manage", handler));
```

- [ ] **Step 4: Create `pages/api/admin/roles/staff.ts` (create staff)**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { UserAdminService } from "@/lib/services/UserAdminService";

const Body = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(8).max(20),
  role: z.enum(["customer_service", "head_coordinator"]),
});

export default withMethod(
  "POST",
  AuthGuards.withPermission("roles.manage", async (req: NextApiRequest, res: NextApiResponse, session) => {
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    await Db.connect();
    try {
      const out = await UserAdminService.createStaff(parsed.data, { id: session.user.id, email: session.user.email ?? "" });
      ApiResponse.ok(res, { userId: out.userId }, 201);
    } catch (err) {
      if ((err as Error).message === "EMAIL_TAKEN") return ApiResponse.error(res, "EMAIL_TAKEN", "Email sudah terdaftar", 409);
      throw err;
    }
  })
);
```

- [ ] **Step 5: Create `pages/api/admin/roles/[userId]/role.ts`**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { UserAdminService } from "@/lib/services/UserAdminService";

const Body = z.object({
  role: z.enum(["user", "agent", "head_coordinator", "customer_service", "super_admin"]),
  headCoordinatorId: z.string().optional(),
});

export default withMethod(
  "POST",
  AuthGuards.withPermission("roles.manage", async (req: NextApiRequest, res: NextApiResponse, session) => {
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    await Db.connect();
    try {
      await UserAdminService.changeRole(String(req.query.userId), parsed.data.role, { id: session.user.id, email: session.user.email ?? "" }, { headCoordinatorId: parsed.data.headCoordinatorId });
      ApiResponse.ok(res, { done: true });
    } catch (err) {
      const code = (err as Error).message;
      const map: Record<string, [number, string]> = {
        USER_NOT_FOUND: [404, "Pengguna tidak ditemukan"],
        LAST_SUPER_ADMIN: [409, "Tidak bisa menurunkan super admin terakhir"],
        HEAD_COORDINATOR_REQUIRED: [400, "Agent wajib memiliki koordinator"],
        HEAD_COORDINATOR_INVALID: [400, "Koordinator tidak valid"],
      };
      if (map[code]) return ApiResponse.error(res, code, map[code][1], map[code][0]);
      throw err;
    }
  })
);
```

- [ ] **Step 6: Create `pages/api/admin/roles/[userId]/transfer.ts`**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { UserAdminService } from "@/lib/services/UserAdminService";

const Body = z.object({ headCoordinatorId: z.string().min(1) });

export default withMethod(
  "POST",
  AuthGuards.withPermission("roles.manage", async (req: NextApiRequest, res: NextApiResponse, session) => {
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    await Db.connect();
    try {
      await UserAdminService.transferAgent(String(req.query.userId), parsed.data.headCoordinatorId, { id: session.user.id, email: session.user.email ?? "" });
      ApiResponse.ok(res, { done: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "AGENT_NOT_FOUND") return ApiResponse.error(res, code, "Agent tidak ditemukan", 404);
      if (code === "HEAD_COORDINATOR_INVALID") return ApiResponse.error(res, code, "Koordinator tidak valid", 400);
      throw err;
    }
  })
);
```

- [ ] **Step 7: Create `pages/admin/roles/index.tsx`**

```tsx
import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import toast from "react-hot-toast";

type Staff = {
  id: string;
  fullName: string;
  email: string;
  role: "agent" | "head_coordinator" | "customer_service" | "super_admin";
  status: string;
  referralCode: string | null;
  coordinatorName: string | null;
  createdAt: string;
};
type Coordinator = { id: string; fullName: string };

const ROLE_TABS = ["all", "agent", "head_coordinator", "customer_service", "super_admin"] as const;
const ROLE_LABEL: Record<string, string> = {
  agent: "Agent",
  head_coordinator: "Koordinator",
  customer_service: "CS",
  super_admin: "Super Admin",
};

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "roles.manage");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName, viewerRole: result.viewer.role } };
};

function RolesPage() {
  const [role, setRole] = useState<(typeof ROLE_TABS)[number]>("all");
  const [q, setQ] = useState("");
  const [data, setData] = useState<{ items: Staff[]; coordinators: Coordinator[] } | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({ fullName: "", email: "", phone: "", role: "customer_service" as "customer_service" | "head_coordinator" });

  const load = () => {
    setData(null);
    fetch(`/api/admin/roles?role=${role}&q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then((j) => setData(j.ok ? j.data : { items: [], coordinators: [] }));
  };

  useEffect(load, [role]);

  const submitCreate = async () => {
    const res = await fetch("/api/admin/roles/staff", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(createForm) });
    const j = await res.json();
    if (j.ok) {
      toast.success("Staf dibuat, password sementara dikirim via email");
      setShowCreate(false);
      setCreateForm({ fullName: "", email: "", phone: "", role: "customer_service" });
      load();
    } else {
      toast.error(j.error?.message ?? "Gagal");
    }
  };

  const changeRole = async (s: Staff) => {
    const target = window.prompt("Role baru (user/agent/head_coordinator/customer_service/super_admin):", s.role);
    if (!target) return;
    let headCoordinatorId: string | undefined;
    if (target === "agent") {
      const list = (data?.coordinators ?? []).map((c, i) => `${i + 1}. ${c.fullName}`).join("\n");
      const pick = window.prompt(`Pilih koordinator (nomor):\n${list}`);
      const idx = Number(pick) - 1;
      headCoordinatorId = data?.coordinators[idx]?.id;
    }
    const res = await fetch(`/api/admin/roles/${s.id}/role`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: target, headCoordinatorId }) });
    const j = await res.json();
    if (j.ok) { toast.success("Role diperbarui"); load(); } else { toast.error(j.error?.message ?? "Gagal"); }
  };

  const transfer = async (s: Staff) => {
    const list = (data?.coordinators ?? []).map((c, i) => `${i + 1}. ${c.fullName}`).join("\n");
    const pick = window.prompt(`Pindah ke koordinator (nomor):\n${list}`);
    const idx = Number(pick) - 1;
    const headCoordinatorId = data?.coordinators[idx]?.id;
    if (!headCoordinatorId) return;
    const res = await fetch(`/api/admin/roles/${s.id}/transfer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ headCoordinatorId }) });
    const j = await res.json();
    if (j.ok) { toast.success("Agent dipindahkan"); load(); } else { toast.error(j.error?.message ?? "Gagal"); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {ROLE_TABS.map((t) => (
            <button key={t} onClick={() => setRole(t)} className={`rounded-xl px-3 py-1.5 text-sm font-medium transition ${role === t ? "clay-navy text-white" : "bg-white/70 text-slate-600 hover:text-navy-900"}`}>
              {t === "all" ? "Semua" : ROLE_LABEL[t]}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <Input placeholder="Cari nama / email" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load()} className="w-52" />
          <Button variant="clay" onClick={() => setShowCreate((v) => !v)}>Tambah Staf</Button>
        </div>
      </div>

      {showCreate && (
        <Card variant="glass" className="space-y-3 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label>Nama lengkap</Label><Input value={createForm.fullName} onChange={(e) => setCreateForm((s) => ({ ...s, fullName: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>Email</Label><Input type="email" value={createForm.email} onChange={(e) => setCreateForm((s) => ({ ...s, email: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>No. handphone</Label><Input value={createForm.phone} onChange={(e) => setCreateForm((s) => ({ ...s, phone: e.target.value }))} /></div>
            <div className="space-y-1.5">
              <Label>Role</Label>
              <select className="clay-inset h-10 w-full rounded-xl bg-white px-3 text-sm" value={createForm.role} onChange={(e) => setCreateForm((s) => ({ ...s, role: e.target.value as "customer_service" | "head_coordinator" }))}>
                <option value="customer_service">Customer Service</option>
                <option value="head_coordinator">Koordinator Sales</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowCreate(false)}>Batal</Button>
            <Button variant="clay" onClick={submitCreate}>Simpan</Button>
          </div>
        </Card>
      )}

      <Card variant="glass" className="overflow-x-auto p-0">
        {data === null ? (
          <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : data.items.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">Belum ada staf.</p>
        ) : (
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
              <tr><th className="px-4 py-3">Nama</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Koordinator</th><th className="px-4 py-3">Kode</th><th className="px-4 py-3">Aksi</th></tr>
            </thead>
            <tbody>
              {data.items.map((s) => (
                <tr key={s.id} className="border-t border-white/60">
                  <td className="px-4 py-3 font-medium">{s.fullName}</td>
                  <td className="px-4 py-3 text-slate-500">{s.email}</td>
                  <td className="px-4 py-3"><Badge>{ROLE_LABEL[s.role]}</Badge></td>
                  <td className="px-4 py-3 text-slate-500">{s.coordinatorName ?? "—"}</td>
                  <td className="px-4 py-3 font-mono text-xs">{s.referralCode ?? "—"}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="ghost" onClick={() => changeRole(s)}>Ubah Role</Button>
                      {s.role === "agent" && <Button size="sm" variant="ghost" onClick={() => transfer(s)}>Pindah Koordinator</Button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

RolesPage.getLayout = withDashboardLayout("Role & Staf");
export default RolesPage;
```

Note: the `Badge` tone and `Button` variants must match the real component APIs (verified in Task 18 Step 6); the `window.prompt` flows are acceptable for the admin console but may be upgraded to Dialogs later.

- [ ] **Step 8: Verify type-check + build**

Run: `npx tsc --noEmit`
Expected: exit 0.

Run: `npm run build`
Expected: build succeeds.

- [ ] **Step 9: Commit**

```bash
git add lib/services/UserAdminService.ts pages/api/admin/roles pages/admin/roles && git commit -m "Add role management: create staff, change role, transfer agent

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 21: Coordinator area (/team)

**Files:**
- Create: `pages/api/team/agents.ts`
- Create: `pages/api/team/users.ts`
- Create: `pages/api/team/sales.ts`
- Create: `pages/api/team/commissions.ts`
- Create: `pages/team/index.tsx`
- Create: `pages/team/agents.tsx`
- Create: `pages/team/users.tsx`
- Create: `pages/team/sales.tsx`
- Create: `pages/team/commissions.tsx`

**Interfaces:**
- Consumes: `AuthGuards.withPermission("team.read")` and `"sales.read.own"` (Task 4); `PageGuards.requirePermission` (Task 4); `User.headCoordinatorId`, `Purchase.attribution`, `Commission` (Tasks 7, 9, 15).
- Produces: `/team` coordinator dashboard, all data scoped to `session.user.id` as the head coordinator.

- [ ] **Step 1: Create `pages/api/team/agents.ts` (scoped by session)**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { User, Purchase } from "@/lib/db/models";

async function handler(_req: NextApiRequest, res: NextApiResponse, session: import("next-auth").Session) {
  await Db.connect();
  const agents = await User.find({ role: "agent", headCoordinatorId: session.user.id })
    .select("fullName email referralCode createdAt")
    .lean();
  const agentIds = agents.map((a) => a._id);

  const clientCounts = await User.aggregate<{ _id: unknown; count: number }>([
    { $match: { referredBy: { $in: agentIds } } },
    { $group: { _id: "$referredBy", count: { $sum: 1 } } },
  ]);
  const salesByAgent = await Purchase.aggregate<{ _id: unknown; count: number; gross: number }>([
    { $match: { status: "paid", "attribution.agentId": { $in: agentIds } } },
    { $group: { _id: "$attribution.agentId", count: { $sum: 1 }, gross: { $sum: "$amount" } } },
  ]);
  const cc = new Map(clientCounts.map((r) => [String(r._id), r.count]));
  const sc = new Map(salesByAgent.map((r) => [String(r._id), r]));

  ApiResponse.ok(res, {
    items: agents.map((a) => ({
      id: String(a._id),
      fullName: a.fullName,
      email: a.email,
      referralCode: a.referralCode ?? null,
      clientCount: cc.get(String(a._id)) ?? 0,
      salesCount: sc.get(String(a._id))?.count ?? 0,
      salesGross: sc.get(String(a._id))?.gross ?? 0,
    })),
  });
}

export default withMethod("GET", AuthGuards.withPermission("team.read", handler));
```

- [ ] **Step 2: Create `pages/api/team/users.ts` (clients under my agents)**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { User } from "@/lib/db/models";

async function handler(_req: NextApiRequest, res: NextApiResponse, session: import("next-auth").Session) {
  await Db.connect();
  const agents = await User.find({ role: "agent", headCoordinatorId: session.user.id }).select("_id fullName").lean();
  const agentIds = agents.map((a) => a._id);
  const agentName = new Map(agents.map((a) => [String(a._id), a.fullName]));

  const clients = await User.find({ role: "user", referredBy: { $in: agentIds } })
    .select("fullName email status referredBy createdAt")
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();

  ApiResponse.ok(res, {
    items: clients.map((c) => ({
      id: String(c._id),
      fullName: c.fullName,
      email: c.email,
      status: c.status,
      agentName: agentName.get(String(c.referredBy)) ?? "—",
      createdAt: c.createdAt,
    })),
  });
}

export default withMethod("GET", AuthGuards.withPermission("team.read", handler));
```

- [ ] **Step 3: Create `pages/api/team/sales.ts` (sales recap per agent, own)**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { User, Purchase } from "@/lib/db/models";

async function handler(_req: NextApiRequest, res: NextApiResponse, session: import("next-auth").Session) {
  await Db.connect();
  const agents = await User.find({ role: "agent", headCoordinatorId: session.user.id }).select("_id fullName").lean();
  const agentIds = agents.map((a) => a._id);
  const agentName = new Map(agents.map((a) => [String(a._id), a.fullName]));

  const rows = await Purchase.aggregate<{ _id: unknown; count: number; gross: number; nett: number }>([
    { $match: { status: "paid", "attribution.agentId": { $in: agentIds } } },
    { $group: { _id: "$attribution.agentId", count: { $sum: 1 }, gross: { $sum: "$amount" }, nett: { $sum: { $ifNull: ["$taxes.nettAmount", "$amount"] } } } },
    { $sort: { gross: -1 } },
  ]);

  ApiResponse.ok(res, {
    rows: rows.map((r) => ({ agentId: String(r._id), agentName: agentName.get(String(r._id)) ?? "—", count: r.count, gross: r.gross, nett: r.nett })),
  });
}

export default withMethod("GET", AuthGuards.withPermission("sales.read.own", handler));
```

- [ ] **Step 4: Create `pages/api/team/commissions.ts` (my HC commissions, read-only)**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Commission } from "@/lib/db/models";

async function handler(_req: NextApiRequest, res: NextApiResponse, session: import("next-auth").Session) {
  await Db.connect();
  const rows = await Commission.find({ beneficiaryType: "head_coordinator", beneficiaryUserId: session.user.id })
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();
  ApiResponse.ok(res, {
    items: rows.map((r) => ({ id: String(r._id), packageName: r.packageSnapshot.name, pct: r.pct, amount: r.amount, status: r.status, createdAt: r.createdAt })),
  });
}

export default withMethod("GET", AuthGuards.withPermission("commissions.read.own", handler));
```

- [ ] **Step 5: Create the five `/team` pages**

Create `pages/team/index.tsx` (KPI overview pulling `/api/team/agents` + `/api/team/commissions`):

```tsx
import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const idr = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "team.read");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName, viewerRole: result.viewer.role } };
};

function TeamHome() {
  const [agents, setAgents] = useState<{ clientCount: number; salesCount: number; salesGross: number }[] | null>(null);
  const [comms, setComms] = useState<{ amount: number; status: string }[] | null>(null);

  useEffect(() => {
    fetch("/api/team/agents").then((r) => r.json()).then((j) => setAgents(j.ok ? j.data.items : []));
    fetch("/api/team/commissions").then((r) => r.json()).then((j) => setComms(j.ok ? j.data.items : []));
  }, []);

  const loading = agents === null || comms === null;
  const agentCount = agents?.length ?? 0;
  const clientTotal = (agents ?? []).reduce((s, a) => s + a.clientCount, 0);
  const grossTotal = (agents ?? []).reduce((s, a) => s + a.salesGross, 0);
  const commPending = (comms ?? []).filter((c) => c.status === "pending" || c.status === "approved").reduce((s, c) => s + c.amount, 0);
  const commPaid = (comms ?? []).filter((c) => c.status === "paid").reduce((s, c) => s + c.amount, 0);

  const tiles = [
    { label: "Agent", value: String(agentCount) },
    { label: "Klien", value: String(clientTotal) },
    { label: "Penjualan (gross)", value: idr(grossTotal) },
    { label: "Komisi pending", value: idr(commPending) },
    { label: "Komisi dibayar", value: idr(commPaid) },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {loading
        ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-2xl" />)
        : tiles.map((t) => (
            <Card key={t.label} variant="glass" className="p-5">
              <p className="text-xs uppercase tracking-wide text-slate-400">{t.label}</p>
              <p className="mt-2 text-2xl font-semibold text-navy-900">{t.value}</p>
            </Card>
          ))}
    </div>
  );
}

TeamHome.getLayout = withDashboardLayout("Ringkasan Tim");
export default TeamHome;
```

Create `pages/team/agents.tsx`, `pages/team/users.tsx`, `pages/team/sales.tsx`, `pages/team/commissions.tsx` each following the same skeleton: SSR `PageGuards.requirePermission(ctx, "team.read")` (for `sales.tsx` use `"sales.read.own"`, for `commissions.tsx` use `"commissions.read.own"`), fetch the matching `/api/team/*` endpoint, render a `Card variant="glass"` table with a `Skeleton` loading state and Bahasa Indonesia headers:
- `agents.tsx`: columns Nama, Email, Kode referral, Jumlah klien, Transaksi, Penjualan (gross) — from `/api/team/agents`.
- `users.tsx`: columns Nama, Email, Agent, Status, Tanggal daftar — from `/api/team/users`.
- `sales.tsx`: columns Agent, Transaksi, Gross, Nett + a totals footer — from `/api/team/sales`.
- `commissions.tsx`: columns Tanggal, Paket, %, Nominal, Status (read-only, no action buttons) — from `/api/team/commissions`.

Each ends with `Page.getLayout = withDashboardLayout("<Title>");` and default-exports the component. Use the same table markup as `pages/admin/commissions/index.tsx` (Task 18 Step 5) as the structural template.

- [ ] **Step 6: Verify type-check + build**

Run: `npx tsc --noEmit`
Expected: exit 0.

Run: `npm run build`
Expected: build succeeds.

- [ ] **Step 7: Commit**

```bash
git add pages/api/team pages/team && git commit -m "Add coordinator area scoped to owned agents

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 22: Agent area (/sales)

**Files:**
- Create: `pages/api/sales/clients.ts`
- Create: `pages/api/sales/summary.ts`
- Create: `pages/sales/index.tsx`
- Create: `pages/sales/clients.tsx`

**Interfaces:**
- Consumes: `AuthGuards.withPermission("sales.read.own")` (Task 4); `PageGuards.requirePermission` (Task 4); `ReferralService.ensureCode` (Task 11); `Purchase.attribution` (Task 9).
- Produces: `/sales` agent dashboard scoped to `referredBy = session.user.id`, with a copyable referral link.

- [ ] **Step 1: Create `pages/api/sales/summary.ts`**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { User, Purchase } from "@/lib/db/models";
import { ReferralService } from "@/lib/services/ReferralService";

async function handler(_req: NextApiRequest, res: NextApiResponse, session: import("next-auth").Session) {
  await Db.connect();
  const code = await ReferralService.ensureCode(session.user.id);
  const clientCount = await User.countDocuments({ role: "user", referredBy: session.user.id });
  const agg = await Purchase.aggregate<{ count: number; gross: number; nett: number }>([
    { $match: { status: "paid", "attribution.agentId": { $oid: session.user.id } } },
    { $group: { _id: null, count: { $sum: 1 }, gross: { $sum: "$amount" }, nett: { $sum: { $ifNull: ["$taxes.nettAmount", "$amount"] } } } },
  ]);
  ApiResponse.ok(res, {
    referralCode: code,
    clientCount,
    salesCount: agg[0]?.count ?? 0,
    salesGross: agg[0]?.gross ?? 0,
    salesNett: agg[0]?.nett ?? 0,
  });
}

export default withMethod("GET", AuthGuards.withPermission("sales.read.own", handler));
```

Note: `{ $oid: ... }` is not valid Mongo. Replace the `$match` with a pre-computed `ObjectId`:

```ts
import { Types } from "mongoose";
// ...
    { $match: { status: "paid", "attribution.agentId": new Types.ObjectId(session.user.id) } },
```

- [ ] **Step 2: Create `pages/api/sales/clients.ts`**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { User } from "@/lib/db/models";

async function handler(_req: NextApiRequest, res: NextApiResponse, session: import("next-auth").Session) {
  await Db.connect();
  const clients = await User.find({ role: "user", referredBy: session.user.id })
    .select("fullName email status createdAt")
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();
  ApiResponse.ok(res, {
    items: clients.map((c) => ({ id: String(c._id), fullName: c.fullName, email: c.email, status: c.status, createdAt: c.createdAt })),
  });
}

export default withMethod("GET", AuthGuards.withPermission("sales.read.own", handler));
```

- [ ] **Step 3: Create `pages/sales/index.tsx`**

```tsx
import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import toast from "react-hot-toast";

const idr = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "sales.read.own");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName, viewerRole: result.viewer.role } };
};

function SalesHome() {
  const [data, setData] = useState<{ referralCode: string; clientCount: number; salesCount: number; salesGross: number; salesNett: number } | null>(null);

  useEffect(() => {
    fetch("/api/sales/summary").then((r) => r.json()).then((j) => setData(j.ok ? j.data : null));
  }, []);

  const link = data ? `https://registrasi.govista.co.id/register?ref=${data.referralCode}` : "";
  const copy = () => { navigator.clipboard.writeText(link); toast.success("Link disalin"); };

  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-2xl" />)}</div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Card variant="glass" className="p-5">
        <p className="text-xs uppercase tracking-wide text-slate-400">Link referral Anda</p>
        <p className="mt-2 font-mono text-lg font-bold text-navy-900">{data.referralCode}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <code className="clay-inset break-all rounded-xl bg-white px-3 py-2 text-xs text-slate-600">{link}</code>
          <Button variant="clay" size="sm" onClick={copy}>Salin link</Button>
        </div>
        <p className="mt-2 text-xs text-slate-500">Bagikan link ini agar klien terdaftar di bawah Anda.</p>
      </Card>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Klien", value: String(data.clientCount) },
          { label: "Transaksi lunas", value: String(data.salesCount) },
          { label: "Penjualan (nett)", value: idr(data.salesNett) },
        ].map((t) => (
          <Card key={t.label} variant="glass" className="p-5">
            <p className="text-xs uppercase tracking-wide text-slate-400">{t.label}</p>
            <p className="mt-2 text-2xl font-semibold text-navy-900">{t.value}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

SalesHome.getLayout = withDashboardLayout("Ringkasan Sales");
export default SalesHome;
```

- [ ] **Step 4: Create `pages/sales/clients.tsx`**

Follow the same skeleton as `pages/team/users.tsx`: SSR `PageGuards.requirePermission(ctx, "sales.read.own")`, fetch `/api/sales/clients`, render a `Card variant="glass"` table (columns Nama, Email, Status, Tanggal daftar) with a `Skeleton` loading state, end with `Page.getLayout = withDashboardLayout("Klien Saya");`.

- [ ] **Step 5: Verify type-check + build**

Run: `npx tsc --noEmit`
Expected: exit 0.

Run: `npm run build`
Expected: build succeeds.

- [ ] **Step 6: Commit**

```bash
git add pages/api/sales pages/sales && git commit -m "Add agent area with referral link and own client list

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 23: Financial report v2 (gross/PPN/nett + commission breakdown)

**Files:**
- Modify: `lib/services/ReportsService.ts`
- Modify: `pages/admin/reports/financial.tsx`
- Modify: `pages/api/admin/reports/financial.csv.ts`

**Interfaces:**
- Consumes: `Commission` model (Task 15); `Purchase.taxes` (Task 9); `PpnCalculator` (Task 3).
- Produces: `FinancialReport` (extended and exported from `ReportsService`) with `revenue.purchase.{gross,ppn,nett}`, `taxes.ppnFromPackages`, `liabilities.commissions.{byParty,total}`, and `net.companyNet`. Consumed by the financial page + CSV.

- [ ] **Step 1: Swap the commission source and add package tax + party breakdown in `financialReport`**

In `lib/services/ReportsService.ts`, at the top import block, replace the `AffiliateCommission` import with `Commission`:

```ts
import { Commission } from "@/lib/db/models";
```

(Remove `AffiliateCommission` from the imports if it is no longer referenced elsewhere in the file.)

Replace the purchase-revenue aggregation (section 1) so it also sums the tax snapshots. Change the first aggregate's `$group` to:

```ts
        { $group: { _id: null, count: { $sum: 1 }, total: { $sum: "$amount" }, ppn: { $sum: { $ifNull: ["$taxes.ppnAmount", 0] } }, nett: { $sum: { $ifNull: ["$taxes.nettAmount", "$amount"] } } } },
```

and extend `purchaseRevenue` to:

```ts
    const purchaseRevenue = {
      count: purchaseAgg[0]?.count ?? 0,
      total: purchaseAgg[0]?.total ?? 0,
      ppn: purchaseAgg[0]?.ppn ?? 0,
      nett: purchaseAgg[0]?.nett ?? 0,
      byType: purchaseByType.map((row) => ({ type: row._id, count: row.count, total: row.total })),
    };
```

Replace section 3 (affiliate commissions paid) with a Commission party+pct breakdown:

```ts
    const commRows = await Commission.aggregate<{ _id: { party: string; pct: number }; count: number; total: number }>([
      { $match: { status: "paid", paidAt: { $gte: from, $lte: to } } },
      { $group: { _id: { party: "$beneficiaryType", pct: "$pct" }, count: { $sum: 1 }, total: { $sum: "$amount" } } },
    ]);
    const byPartyMap = new Map<string, { party: string; count: number; total: number; byPct: { pct: number; count: number; total: number }[] }>();
    let commissionsTotal = 0;
    for (const r of commRows) {
      commissionsTotal += r.total;
      const key = r._id.party;
      if (!byPartyMap.has(key)) byPartyMap.set(key, { party: key, count: 0, total: 0, byPct: [] });
      const p = byPartyMap.get(key)!;
      p.count += r.count;
      p.total += r.total;
      p.byPct.push({ pct: r._id.pct, count: r.count, total: r.total });
    }
    const commissionsOutflow = { byParty: Array.from(byPartyMap.values()), total: commissionsTotal };
```

Replace section 5's third pending aggregate to use `Commission`:

```ts
      Commission.aggregate<{ count: number; total: number }>([
        { $match: { status: { $in: ["pending", "approved"] }, createdAt: { $gte: from, $lte: to } } },
        { $group: { _id: null, count: { $sum: 1 }, total: { $sum: "$amount" } } },
      ]),
```

Replace the final totals + return object:

```ts
    const totalRevenue = purchaseRevenue.total + invoiceRevenue.subtotal;
    const cashIn = purchaseRevenue.total + invoiceRevenue.grandTotalPaid;
    const companyNet = purchaseRevenue.nett + invoiceRevenue.subtotal - commissionsOutflow.total;

    return {
      range,
      revenue: { purchase: purchaseRevenue, invoice: invoiceRevenue, totalRevenue, cashIn },
      liabilities: { commissions: commissionsOutflow },
      taxes: {
        ppnFromPackages: purchaseRevenue.ppn,
        ppnCollected: invoiceRevenue.ppnCollected,
        pphWithheld: invoiceRevenue.pphWithheld,
      },
      net: { companyNet },
      vouchers: voucherDiscounts,
      pending,
    };
```

- [ ] **Step 2: Update the exported `FinancialReport` type**

Replace the `FinancialReport` type with:

```ts
export type FinancialReport = {
  range: { from: Date; to: Date };
  revenue: {
    purchase: {
      count: number;
      total: number;
      ppn: number;
      nett: number;
      byType: Array<{ type: string; count: number; total: number }>;
    };
    invoice: { count: number; subtotal: number; ppnCollected: number; pphWithheld: number; grandTotalPaid: number };
    totalRevenue: number;
    cashIn: number;
  };
  liabilities: {
    commissions: {
      byParty: Array<{ party: "developer" | "head_coordinator"; count: number; total: number; byPct: Array<{ pct: number; count: number; total: number }> }>;
      total: number;
    };
  };
  taxes: { ppnFromPackages: number; ppnCollected: number; pphWithheld: number };
  net: { companyNet: number };
  vouchers: { count: number; total: number };
  pending: {
    pendingPurchases: { count: number; total: number };
    pendingInvoices: { count: number; total: number };
    pendingCommissions: { count: number; total: number };
  };
};
```

- [ ] **Step 3: Update the page to import the type and render new sections**

In `pages/admin/reports/financial.tsx`, remove the locally duplicated `Report` type and import it:

```ts
import type { FinancialReport } from "@/lib/services/ReportsService";
```

Use `FinancialReport` wherever the local type was used. Update the KPI cards and sections: show Pendapatan (gross `revenue.purchase.total`, PPN `revenue.purchase.ppn`, nett `revenue.purchase.nett`), Posisi Pajak (add `taxes.ppnFromPackages`), Kewajiban Komisi (a table iterating `liabilities.commissions.byParty` with party label + each `byPct` row showing pct, count, total), and a headline KPI "Nett Perusahaan" = `net.companyNet`. Keep the existing glass/Card styling.

- [ ] **Step 4: Update the CSV writer**

In `pages/api/admin/reports/financial.csv.ts`, replace the hard-coded rows so they read the new shape: Pendapatan rows (gross/PPN/nett), Pajak rows (PPN paket + PPN invoice + PPh), a commission row per `byParty`+`byPct` entry (columns: Bagian="Komisi", Item=`${party} ${pct}%`, Jumlah=total, Count=count), and a "Nett Perusahaan" row = `net.companyNet`. Keep the `[Bagian, Item, Jumlah (IDR), Count]` header and filename convention.

- [ ] **Step 5: Verify type-check + build**

Run: `npx tsc --noEmit`
Expected: exit 0.

Run: `npm run build`
Expected: build succeeds.

- [ ] **Step 6: Commit**

```bash
git add lib/services/ReportsService.ts pages/admin/reports/financial.tsx pages/api/admin/reports/financial.csv.ts && git commit -m "Upgrade financial report to gross/PPN/nett with commission breakdown

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 24: Sales report per agent (admin)

**Files:**
- Modify: `lib/services/ReportsService.ts`
- Create: `pages/api/admin/reports/sales.ts`
- Create: `pages/api/admin/reports/sales.csv.ts`
- Create: `pages/admin/reports/sales.tsx`
- Modify: `pages/admin/reports/index.tsx`

**Interfaces:**
- Consumes: `Purchase.attribution` (Task 9); `AuthGuards.withPermission("reports.sales")` (Task 4); `parseRange` + `rangeForFilename` from `lib/services/reportRange.ts` (existing).
- Produces: `ReportsService.salesReport(from, to, scope?)`; `/admin/reports/sales` + CSV.

- [ ] **Step 1: Add `salesReport` to `ReportsService`**

Add this static method to `class ReportsService`:

```ts
  static async salesReport(
    from: Date,
    to: Date,
    scope?: { agentId?: string; headCoordinatorId?: string }
  ): Promise<{ rows: Array<{ agentId: string | null; agentName: string; coordinatorName: string | null; count: number; gross: number; nett: number }>; totals: { count: number; gross: number; nett: number } }> {
    const { User } = await import("@/lib/db/models");
    const { Types } = await import("mongoose");

    let agentIds: mongoose.Types.ObjectId[] | null = null;
    if (scope?.agentId) agentIds = [new Types.ObjectId(scope.agentId)];
    else if (scope?.headCoordinatorId) {
      const agents = await User.find({ role: "agent", headCoordinatorId: scope.headCoordinatorId }).select("_id").lean();
      agentIds = agents.map((a) => a._id as mongoose.Types.ObjectId);
    }

    const match: Record<string, unknown> = { status: "paid", paidAt: { $gte: from, $lte: to } };
    if (agentIds) match["attribution.agentId"] = { $in: agentIds };

    const agg = await Purchase.aggregate<{ _id: unknown; count: number; gross: number; nett: number }>([
      { $match: match },
      { $group: { _id: "$attribution.agentId", count: { $sum: 1 }, gross: { $sum: "$amount" }, nett: { $sum: { $ifNull: ["$taxes.nettAmount", "$amount"] } } } },
      { $sort: { gross: -1 } },
    ]);

    const ids = agg.map((r) => r._id).filter(Boolean) as mongoose.Types.ObjectId[];
    const agents = await User.find({ _id: { $in: ids } }).select("fullName headCoordinatorId").populate("headCoordinatorId", "fullName").lean();
    const nameById = new Map(agents.map((a) => [String(a._id), { name: a.fullName, coord: (a.headCoordinatorId as unknown as { fullName?: string })?.fullName ?? null }]));

    const rows = agg.map((r) => {
      const info = r._id ? nameById.get(String(r._id)) : undefined;
      return {
        agentId: r._id ? String(r._id) : null,
        agentName: r._id ? info?.name ?? "—" : "Tanpa atribusi",
        coordinatorName: info?.coord ?? null,
        count: r.count,
        gross: r.gross,
        nett: r.nett,
      };
    });
    const totals = rows.reduce((t, r) => ({ count: t.count + r.count, gross: t.gross + r.gross, nett: t.nett + r.nett }), { count: 0, gross: 0, nett: 0 });
    return { rows, totals };
  }
```

Ensure `mongoose` is imported at the top of the file (`import mongoose from "mongoose";`) for the type annotations; if only types are needed, use `import type mongoose from "mongoose";`.

- [ ] **Step 2: Create `pages/api/admin/reports/sales.ts`**

Mirror `pages/api/admin/reports/money.ts` (read it first for the exact `parseRange` usage), but call `ReportsService.salesReport(range.from, range.to)` and guard with `AuthGuards.withPermission("reports.sales", handler)`. Return `{ rows, totals }`.

- [ ] **Step 3: Create `pages/api/admin/reports/sales.csv.ts`**

Mirror `pages/api/admin/reports/financial.csv.ts` structure: header `[Agent, Koordinator, Transaksi, Gross (IDR), Nett (IDR)]`, one row per `rows` entry, a final totals row; filename `govista-sales-{from}_{to}.csv` via `rangeForFilename`. Guard with `reports.sales`.

- [ ] **Step 4: Create `pages/admin/reports/sales.tsx`**

Mirror `pages/admin/reports/money.tsx` (read it for the DateRangePicker + fetch + table pattern): SSR `PageGuards.requirePermission(ctx, "reports.sales")`, DateRangePicker, fetch `/api/admin/reports/sales`, render a `Card variant="glass"` table (Agent, Koordinator, Transaksi, Gross, Nett) + totals footer + a "Unduh CSV" link to `/api/admin/reports/sales.csv` with the same query. `Page.getLayout = withDashboardLayout("Penjualan Agent");`.

- [ ] **Step 5: Add a card to the reports hub**

In `pages/admin/reports/index.tsx`, add a fourth card linking to `/admin/reports/sales` titled "Penjualan Agent" with a short description, matching the existing card markup.

- [ ] **Step 6: Verify type-check + build**

Run: `npx tsc --noEmit`
Expected: exit 0.

Run: `npm run build`
Expected: build succeeds.

- [ ] **Step 7: Commit**

```bash
git add lib/services/ReportsService.ts pages/api/admin/reports/sales.ts pages/api/admin/reports/sales.csv.ts pages/admin/reports/sales.tsx pages/admin/reports/index.tsx && git commit -m "Add per-agent sales report

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 25: Retire the legacy affiliate system

**Files:**
- Delete: `pages/dashboard/affiliate.tsx`, `pages/admin/affiliates/**`, `pages/api/affiliate/**`, `pages/api/admin/affiliates/**`, `lib/services/AffiliateService.ts`, `lib/db/models/AffiliateCommission.ts`
- Modify: `lib/db/models/index.ts` and any residual importers found by grep

**Interfaces:**
- Consumes: — (removal only; the commission engine from Tasks 15–18 has fully replaced this).
- Produces: no functional `Affiliate*` references remain (the `affiliate_commission` collection is left in MongoDB for audit; `NOTIF_TYPES` `affiliate_*` values and any historical `ServicePackage.affiliateCommissionPct` schema field remain).

- [ ] **Step 1: Enumerate every reference**

Run: `grep -rniIl "affiliate" pages lib components scripts`
This produces the authoritative list. Classify each: DELETE (the files listed above) vs EDIT (residual imports/links) vs LEAVE (`NOTIF_TYPES` in `lib/db/models/UserNotification.ts`, the `affiliateCommissionPct` schema field in `ServicePackage.ts`, and this file list itself).

- [ ] **Step 2: Delete the affiliate files**

```bash
git rm pages/dashboard/affiliate.tsx lib/services/AffiliateService.ts lib/db/models/AffiliateCommission.ts
git rm -r pages/admin/affiliates pages/api/affiliate pages/api/admin/affiliates
```

- [ ] **Step 3: Remove the model re-export**

In `lib/db/models/index.ts`, delete the `AffiliateCommission` export block:

```ts
export {
  AffiliateCommission,
  AFFILIATE_COMMISSION_STATUSES,
} from "./AffiliateCommission";
export type {
  IAffiliateCommission,
  AffiliateCommissionDoc,
  AffiliateCommissionStatus,
} from "./AffiliateCommission";
```

(Leave `AFFILIATE_COMMISSION_STATUSES` in `lib/db/types.ts` — it is a harmless string constant; remove it only if grep shows no importers.)

- [ ] **Step 4: Fix residual importers**

For every remaining EDIT file from Step 1 (e.g. a stray import of `AffiliateService` in `RegistrationService.ts` left after Task 12, or a `resolveReferrer` caller), remove the import/usage. `RegistrationService` must no longer import `AffiliateService` (Task 12 replaced `resolveReferrer` with `ReferralService.resolveActiveByRole`). Confirm `pages/api/affiliate/me.ts` (the only `ensureReferralCode` caller) is deleted.

- [ ] **Step 5: Verify no functional references remain**

Run: `grep -rniI "AffiliateService\|AffiliateCommission\|/affiliate\|dashboard/affiliate" pages lib components`
Expected: no results (matches only inside `lib/db/models/UserNotification.ts` NOTIF_TYPES `affiliate_*` strings and the `ServicePackage.affiliateCommissionPct` field are acceptable — verify any remaining hit is one of those).

Run: `npx tsc --noEmit`
Expected: exit 0.

Run: `npm run build`
Expected: build succeeds.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "Retire legacy affiliate system

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 26: Final verification, migrations, and docs

**Files:**
- Modify: `docs/context/build-status.md`

**Interfaces:**
- Consumes: everything above.
- Produces: green build, run migrations, updated build-status doc.

- [ ] **Step 1: Full test + typecheck + build**

Run: `npm run test`
Expected: all test files pass.

Run: `npx tsc --noEmit`
Expected: exit 0.

Run: `npm run build`
Expected: build succeeds (exit 0).

- [ ] **Step 2: Run the data migrations on the dev database**

These need `.env.local` (MONGODB_URI + MONGODB_DB). Run once each:

Run: `node scripts/migrate-roles.mjs`
Expected: `✓ Migrated N user(s): admin → super_admin` then `Done.`

Run: `node scripts/backfill-purchase-taxes.mjs`
Expected: `✓ Backfilled taxes on N paid purchase(s) (ppnPct=11)` then `Done.`

- [ ] **Step 3: Manual E2E checklist (dev server)**

Run: `npm run dev`, then verify (from spec §12):

- [ ] Super admin creates a coordinator via `/admin/roles` → coordinator gets a referral code.
- [ ] Register an agent via `/register/agent` with the coordinator's code → activation email → agent becomes `active` after activating → lands on `/sales`.
- [ ] Register a client via `/register` with the agent's code (mandatory; invalid code is rejected with a field error) → normal questionnaire → activation → KYC pipeline.
- [ ] Client purchases a package (with non-zero `headCoordinatorCommissionPct` + `developerCommissionPct`) → pay via manual transfer → super admin approves.
- [ ] Assert: the `purchase` doc has `attribution` (agentId + headCoordinatorId) and `taxes` (ppn + nett); exactly 2 `commission` rows exist (developer + head_coordinator) with nett-based `amount`.
- [ ] `/admin/reports/sales` shows the agent's transaction; `/admin/reports/financial` shows gross/PPN/nett + commission breakdown per party.
- [ ] CS account can open `/admin/kyc` and `/admin/purchases` but is redirected/403 on `/admin/reports/financial`, `/admin/config`, `/admin/roles`.
- [ ] Coordinator sees only their own agents' data on `/team/*`; last-super-admin demotion is blocked.

- [ ] **Step 4: Update `docs/context/build-status.md`**

Add a section at the top of the file (after the title) summarizing this feature:

```markdown
## 2026-07-25 — Role management + commission engine

- Roles: user, agent, head_coordinator, customer_service, super_admin (admin migrated to super_admin).
- Central permission matrix (`lib/auth/permissions.ts`) + `AuthGuards.withPermission` + `PageGuards.requirePermission`.
- Commission engine (`lib/services/CommissionService.ts`, `commission` collection): developer + head coordinator rows on paid purchases, nett-based, idempotent per (purchaseId, beneficiaryType); admin ledger at `/admin/commissions`; sweep reconcile.
- Mandatory referral: clients need an active agent code (`/register`), agents need an active coordinator code (`/register/agent`); `/api/referral/validate`.
- PPN 11% inclusive back-out snapshot on purchases; financial report v2 (gross/PPN/nett + commission breakdown) + per-agent sales report.
- Legacy affiliate system retired (data kept for audit).
- Migrations: `scripts/migrate-roles.mjs`, `scripts/backfill-purchase-taxes.mjs`.
```

- [ ] **Step 5: Commit**

```bash
git add docs/context/build-status.md && git commit -m "Document role management and commission engine in build-status

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

- [ ] **Step 6: Finish the branch**

Do NOT deploy and do NOT merge to `main`. Report the branch name and the commit range to the user, and stop. Per the standing rule, deployment and prod promotion are the user's manual call.

