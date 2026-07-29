import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export interface IActivationToken {
  userId: mongoose.Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  consumedAt?: Date;
  createdAt: Date;
}

export type ActivationTokenDoc = HydratedDocument<IActivationToken>;

const ActivationTokenSchema = new Schema<IActivationToken>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    consumedAt: Date,
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "activation_token" }
);

ActivationTokenSchema.index({ userId: 1, consumedAt: 1 });
// TTL index — auto-cleanup expired rows 1 hour after expiry
ActivationTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });

export const ActivationToken: Model<IActivationToken> =
  (mongoose.models.ActivationToken as Model<IActivationToken>) ??
  mongoose.model<IActivationToken>("ActivationToken", ActivationTokenSchema);
