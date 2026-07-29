import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export interface IPasswordResetToken {
  userId: mongoose.Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  consumedAt?: Date;
  requestedFromIp?: string;
  createdAt: Date;
}

export type PasswordResetTokenDoc = HydratedDocument<IPasswordResetToken>;

const PasswordResetTokenSchema = new Schema<IPasswordResetToken>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    consumedAt: Date,
    requestedFromIp: String,
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "password_reset_token" }
);

PasswordResetTokenSchema.index({ userId: 1, consumedAt: 1 });
PasswordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });

export const PasswordResetToken: Model<IPasswordResetToken> =
  (mongoose.models.PasswordResetToken as Model<IPasswordResetToken>) ??
  mongoose.model<IPasswordResetToken>("PasswordResetToken", PasswordResetTokenSchema);
