import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export const AUDIT_ACTIONS = [
  "kyc.approve",
  "kyc.reject",
  "user.suspend",
  "user.reinstate",
  "user.reset_password",
  "user.resend_activation",
  "user.password_reset_request",
  "user.password_reset_self",
  "purchase.approve_manual",
  "purchase.reject_manual",
  "role.change",
  "user.staff_create",
  "agent.transfer",
  "commission.approve",
  "commission.mark_paid",
  "commission.cancel",
  "support.assign",
  "support.status_change",
  "support.knowledge_edit",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export interface IAuditLog {
  actorId: mongoose.Types.ObjectId;
  actorEmail: string;
  action: AuditAction;
  targetUserId?: mongoose.Types.ObjectId;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export type AuditLogDoc = HydratedDocument<IAuditLog>;

const AuditLogSchema = new Schema<IAuditLog>(
  {
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    actorEmail: { type: String, required: true },
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    targetUserId: { type: Schema.Types.ObjectId, ref: "User" },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "audit_log" }
);

AuditLogSchema.index({ targetUserId: 1, createdAt: -1 });
AuditLogSchema.index({ action: 1, createdAt: -1 });

export const AuditLog: Model<IAuditLog> =
  (mongoose.models.AuditLog as Model<IAuditLog>) ??
  mongoose.model<IAuditLog>("AuditLog", AuditLogSchema);
