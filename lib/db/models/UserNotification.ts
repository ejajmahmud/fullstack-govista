import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export const NOTIF_TYPES = [
  "kyc_submitted",
  "kyc_approved",
  "kyc_rejected",
  "account_activated",
  "account_suspended",
  "account_reinstated",
  "password_reset",
  "purchase_paid",
  "purchase_failed",
  "purchase_proof_received",
  "subscription_expired",
  "invoice_sent",
  "invoice_paid",
  "invoice_expired",
  "affiliate_commission_earned",
  "affiliate_commission_paid",
  "commission_earned",
  "commission_paid",
  "agent_registered",
  "package_content_published",
  "support_ticket_created",
  "support_reply",
  "support_resolved",
  "info",
] as const;
export type NotifType = (typeof NOTIF_TYPES)[number];

export const NOTIF_TONES = ["info", "success", "warning", "error"] as const;
export type NotifTone = (typeof NOTIF_TONES)[number];

export interface IUserNotification {
  userId: mongoose.Types.ObjectId;
  type: NotifType;
  tone: NotifTone;
  title: string;
  body: string;
  /** Optional path to navigate when user clicks the notification */
  link?: string;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type UserNotificationDoc = HydratedDocument<IUserNotification>;

const UserNotificationSchema = new Schema<IUserNotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: NOTIF_TYPES, required: true },
    tone: { type: String, enum: NOTIF_TONES, default: "info", required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    link: String,
    readAt: Date,
  },
  { timestamps: true, collection: "user_notification" }
);

UserNotificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });
UserNotificationSchema.index({ userId: 1, createdAt: -1 });

export const UserNotification: Model<IUserNotification> =
  (mongoose.models.UserNotification as Model<IUserNotification>) ??
  mongoose.model<IUserNotification>("UserNotification", UserNotificationSchema);
