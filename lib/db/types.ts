/**
 * Plain TS enums and string-literal constants used by both server and client.
 * Importing from here is safe — no mongoose runtime dragged into client bundles.
 *
 * The Mongoose models in lib/db/models/* re-export these for server-side code,
 * so server callers can keep `import { ... } from '@/lib/db/models'`.
 */

export const PACKAGE_TYPES = ["education", "signal", "ea", "combo"] as const;
export type PackageType = (typeof PACKAGE_TYPES)[number];

export const USER_ROLES = [
  "user",
  "agent",
  "head_coordinator",
  "customer_service",
  "super_admin",
] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = [
  "pending_questionnaire",
  "pending_activation",
  "pending_onboarding",
  "pending_kyc_review",
  "active",
  "kyc_rejected",
  "suspended",
] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const KYC_DOC_TYPES = ["ktp", "selfie"] as const;
export type KycDocType = (typeof KYC_DOC_TYPES)[number];

export const KYC_DOC_STATUSES = [
  "pending_review",
  "approved",
  "rejected",
  "superseded",
] as const;
export type KycDocStatus = (typeof KYC_DOC_STATUSES)[number];

export const PURCHASE_STATUSES = [
  "awaiting_signature",
  "pending",
  "awaiting_review",
  "paid",
  "failed",
  "expired",
  "refunded",
] as const;
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];

export const PAYMENT_METHODS = ["flip", "manual_transfer"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const SUBSCRIPTION_STATUSES = ["active", "expired", "cancelled"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const QUESTION_CATEGORIES = [
  "trading_experience",
  "background_finance",
  "risk_appetite",
  "mandatory",
] as const;
export type QuestionCategory = (typeof QUESTION_CATEGORIES)[number];

export const INPUT_TYPES = ["single_choice", "multi_choice", "numeric", "text"] as const;
export type InputType = (typeof INPUT_TYPES)[number];

export const AFFILIATE_COMMISSION_STATUSES = [
  "pending",
  "approved",
  "paid",
  "cancelled",
] as const;
export type AffiliateCommissionStatus = (typeof AFFILIATE_COMMISSION_STATUSES)[number];

export const INVOICE_STATUSES = [
  "draft",
  "pending_approval",
  "approved",
  "sent",
  "paid",
  "cancelled",
  "expired",
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const PACKAGE_CONTENT_TYPES = ["post", "signal"] as const;
export type PackageContentType = (typeof PACKAGE_CONTENT_TYPES)[number];

export const SIGNAL_DIRECTIONS = ["BUY", "SELL"] as const;
export type SignalDirection = (typeof SIGNAL_DIRECTIONS)[number];

export const SIGNAL_STATUSES = ["active", "closed", "cancelled"] as const;
export type SignalStatus = (typeof SIGNAL_STATUSES)[number];

export const SIGNAL_OUTCOMES = ["tp1", "tp2", "tp3", "sl", "breakeven", "manual"] as const;
export type SignalOutcome = (typeof SIGNAL_OUTCOMES)[number];

export const AGREEMENT_KINDS = ["tos", "privacy", "legacy"] as const;
export type AgreementKind = (typeof AGREEMENT_KINDS)[number];

export const COMMISSION_BENEFICIARY_TYPES = ["developer", "head_coordinator"] as const;
export type CommissionBeneficiaryType = (typeof COMMISSION_BENEFICIARY_TYPES)[number];

export const COMMISSION_STATUSES = ["pending", "approved", "paid", "cancelled"] as const;
export type CommissionStatus = (typeof COMMISSION_STATUSES)[number];

export const SUPPORT_TICKET_STATUSES = [
  "bot",
  "open",
  "pending",
  "resolved",
  "closed",
] as const;
export type SupportTicketStatus = (typeof SUPPORT_TICKET_STATUSES)[number];

export const SUPPORT_TICKET_CATEGORIES = [
  "akun_login",
  "pembayaran",
  "kyc",
  "langganan_produk",
  "lainnya",
] as const;
export type SupportTicketCategory = (typeof SUPPORT_TICKET_CATEGORIES)[number];

export const SUPPORT_TICKET_PRIORITIES = ["low", "normal", "high"] as const;
export type SupportTicketPriority = (typeof SUPPORT_TICKET_PRIORITIES)[number];

export const SUPPORT_MESSAGE_SENDER_ROLES = ["user", "bot", "staff"] as const;
export type SupportMessageSenderRole = (typeof SUPPORT_MESSAGE_SENDER_ROLES)[number];
