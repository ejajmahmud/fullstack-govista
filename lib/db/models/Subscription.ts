import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export const SUBSCRIPTION_STATUSES = ["active", "expired", "cancelled"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export interface ISubscription {
  userId: mongoose.Types.ObjectId;
  packageId: mongoose.Types.ObjectId;
  purchaseId: mongoose.Types.ObjectId;
  status: SubscriptionStatus;
  startDate: Date;
  endDate: Date;
  cancelledAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type SubscriptionDoc = HydratedDocument<ISubscription>;

const SubscriptionSchema = new Schema<ISubscription>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    packageId: { type: Schema.Types.ObjectId, ref: "ServicePackage", required: true },
    purchaseId: { type: Schema.Types.ObjectId, ref: "Purchase", required: true, unique: true },
    status: { type: String, enum: SUBSCRIPTION_STATUSES, default: "active", required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    cancelledAt: Date,
  },
  { timestamps: true, collection: "subscription" }
);

SubscriptionSchema.index({ userId: 1, status: 1 });
SubscriptionSchema.index({ endDate: 1, status: 1 });

export const Subscription: Model<ISubscription> =
  (mongoose.models.Subscription as Model<ISubscription>) ??
  mongoose.model<ISubscription>("Subscription", SubscriptionSchema);
