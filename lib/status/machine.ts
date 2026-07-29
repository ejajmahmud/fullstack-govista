import type { UserStatus } from "@/lib/db/models";

type Route =
  | "auth"
  | "questionnaire"
  | "onboarding"
  | "kyc-status"
  | "dashboard.read"
  | "dashboard.purchase"
  | "admin";

const ALLOWED: Record<Route, ReadonlyArray<UserStatus>> = {
  auth: [
    "pending_questionnaire",
    "pending_onboarding",
    "pending_kyc_review",
    "active",
    "kyc_rejected",
  ],
  questionnaire: ["pending_questionnaire"],
  onboarding: ["pending_onboarding"],
  "kyc-status": ["pending_kyc_review", "kyc_rejected"],
  // Dashboard is the single landing destination for any user who has cleared
  // the email-verification gate. KYC review/rejected users see a status-only
  // view; only `active` users get the full dashboard with purchase actions.
  "dashboard.read": ["active", "pending_kyc_review", "kyc_rejected"],
  "dashboard.purchase": ["active"],
  admin: ["active"],
};

const TRANSITIONS: ReadonlyArray<readonly [UserStatus, UserStatus]> = [
  ["pending_questionnaire", "pending_activation"],
  ["pending_activation", "pending_onboarding"],
  ["pending_onboarding", "pending_kyc_review"],
  ["pending_kyc_review", "active"],
  ["pending_kyc_review", "kyc_rejected"],
  ["kyc_rejected", "pending_kyc_review"],
  ["active", "suspended"],
  ["suspended", "active"],
];

export class UserStatusMachine {
  static canAccess(route: Route, status: UserStatus): boolean {
    return ALLOWED[route].includes(status);
  }

  static canTransition(from: UserStatus, to: UserStatus): boolean {
    return TRANSITIONS.some(([f, t]) => f === from && t === to);
  }

  static assertTransition(from: UserStatus, to: UserStatus): void {
    if (!this.canTransition(from, to)) {
      throw new Error(`Illegal status transition: ${from} → ${to}`);
    }
  }

  static nextRoute(status: UserStatus): string {
    switch (status) {
      case "pending_questionnaire":
        return "/questionnaire";
      case "pending_onboarding":
        return "/onboarding";
      case "kyc_rejected":
        return "/dashboard";
      case "pending_kyc_review":
        return "/dashboard";
      case "active":
        return "/dashboard";
      case "pending_activation":
      case "suspended":
        return "/login";
    }
  }
}
