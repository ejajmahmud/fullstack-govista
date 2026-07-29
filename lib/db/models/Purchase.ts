import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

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

export const PURCHASE_TERMINAL_STATUSES: ReadonlyArray<PurchaseStatus> = [
  "paid",
  "failed",
  "expired",
  "refunded",
];

export const PAYMENT_METHODS = ["flip", "manual_transfer"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface IPurchase {
  purchaseNo: string;
  userId: mongoose.Types.ObjectId;
  packageId: mongoose.Types.ObjectId;
  packageSnapshot: {
    name: string;
    type: string;
    price: number;
    durationDays: number;
  };
  amount: number;
  /** Pre-discount amount (= packageSnapshot.price). Only set when a voucher was applied. */
  originalAmount?: number;
  voucherId?: mongoose.Types.ObjectId;
  voucherCode?: string;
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
  /** Payment method chosen for this purchase. Defaults to "flip" for legacy rows. */
  paymentMethod: PaymentMethod;
  flip: {
    mode: "simulator" | "real";
    billId?: string;
    paymentUrl?: string;
    bankCode?: string;
    paymentMethod?: "va" | "qris";
  };
  /** Filled when paymentMethod === "manual_transfer" */
  manualTransfer?: {
    proofKey?: string;
    proofMime?: string;
    proofUploadedAt?: Date;
    reviewedAt?: Date;
    reviewedBy?: mongoose.Types.ObjectId;
    rejectionReason?: string;
  };
  /** Privy/SimPrivy doc id used to e-sign service agreement before payment */
  agreementDocId?: string;
  /** Snapshot of agreement version signed for this purchase */
  agreementVersion?: string;
  /** Signing URL for the e-sig page (sim or real) */
  agreementSigningUrl?: string;
  agreementSignedAt?: Date;
  paidAt?: Date;
  /** Set when this purchase renews an existing subscription (extends its endDate) instead of creating a new one. */
  renewsSubscriptionId?: mongoose.Types.ObjectId;
  /** One-time guard so a renewal's endDate extension is applied exactly once. */
  renewalApplied?: boolean;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type PurchaseDoc = HydratedDocument<IPurchase>;

const PurchaseSchema = new Schema<IPurchase>(
  {
    purchaseNo: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    packageId: { type: Schema.Types.ObjectId, ref: "ServicePackage", required: true },
    packageSnapshot: {
      name: { type: String, required: true },
      type: { type: String, required: true },
      price: { type: Number, required: true },
      durationDays: { type: Number, required: true },
    },
    amount: { type: Number, required: true },
    originalAmount: { type: Number },
    voucherId: { type: Schema.Types.ObjectId, ref: "Voucher", sparse: true },
    voucherCode: { type: String, trim: true, uppercase: true },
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
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      default: "flip",
      required: true,
    },
    flip: {
      mode: { type: String, enum: ["simulator", "real"], required: true },
      billId: String,
      paymentUrl: String,
      bankCode: String,
      paymentMethod: { type: String, enum: ["va", "qris"] },
    },
    manualTransfer: {
      proofKey: String,
      proofMime: String,
      proofUploadedAt: Date,
      reviewedAt: Date,
      reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
      rejectionReason: String,
    },
    agreementDocId: { type: String, index: true, sparse: true },
    agreementVersion: String,
    agreementSigningUrl: String,
    agreementSignedAt: Date,
    paidAt: Date,
    renewsSubscriptionId: { type: Schema.Types.ObjectId, ref: "Subscription" },
    renewalApplied: { type: Boolean, default: false },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, collection: "purchase" }
);

PurchaseSchema.index({ userId: 1, createdAt: -1 });
PurchaseSchema.index({ status: 1 });
PurchaseSchema.index({ "flip.billId": 1 }, { sparse: true });
PurchaseSchema.index({ paymentMethod: 1, status: 1 });
// Note: voucherId sparse index is declared inline on the field above.

export const Purchase: Model<IPurchase> =
  (mongoose.models.Purchase as Model<IPurchase>) ??
  mongoose.model<IPurchase>("Purchase", PurchaseSchema);
