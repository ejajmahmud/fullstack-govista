import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export interface IBroker {
  name: string;
  code: string;
  description?: string;
  logoKey?: string;
  websiteUrl?: string;
  ibSupportContact?: string;
  isActive: boolean;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type BrokerDoc = HydratedDocument<IBroker>;

const BrokerSchema = new Schema<IBroker>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: String,
    logoKey: String,
    websiteUrl: String,
    ibSupportContact: String,
    isActive: { type: Boolean, default: true, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "broker" }
);

BrokerSchema.index({ isActive: 1, name: 1 });

export const Broker: Model<IBroker> =
  (mongoose.models.Broker as Model<IBroker>) ?? mongoose.model<IBroker>("Broker", BrokerSchema);
