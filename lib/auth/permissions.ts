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
