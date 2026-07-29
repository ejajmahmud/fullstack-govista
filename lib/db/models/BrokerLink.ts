import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export interface IBrokerLink {
  brokerId: mongoose.Types.ObjectId;
  /** Optional: tied to a specific package; null = applies to broker as a whole */
  packageId?: mongoose.Types.ObjectId;
  /** IB code embedded in the redirect URL — broker uses this to attribute */
  ibCode: string;
  redirectUrl: string;
  /** Short label, e.g. "Buka akun standar" */
  label: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type BrokerLinkDoc = HydratedDocument<IBrokerLink>;

const BrokerLinkSchema = new Schema<IBrokerLink>(
  {
    brokerId: { type: Schema.Types.ObjectId, ref: "Broker", required: true },
    packageId: { type: Schema.Types.ObjectId, ref: "ServicePackage" },
    ibCode: { type: String, required: true, trim: true },
    redirectUrl: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true, required: true },
  },
  { timestamps: true, collection: "broker_link" }
);

BrokerLinkSchema.index({ brokerId: 1, isActive: 1 });
BrokerLinkSchema.index({ packageId: 1 });

export const BrokerLink: Model<IBrokerLink> =
  (mongoose.models.BrokerLink as Model<IBrokerLink>) ??
  mongoose.model<IBrokerLink>("BrokerLink", BrokerLinkSchema);
