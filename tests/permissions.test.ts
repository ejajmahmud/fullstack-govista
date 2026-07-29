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
