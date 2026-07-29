import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export interface IIbClickLog {
  userId?: mongoose.Types.ObjectId;
  brokerId: mongoose.Types.ObjectId;
  brokerLinkId: mongoose.Types.ObjectId;
  /** sha256(ip + secret) — privacy-preserving */
  ipHash?: string;
  userAgent?: string;
  referrer?: string;
  clickedAt: Date;
}

export type IbClickLogDoc = HydratedDocument<IIbClickLog>;

const IbClickLogSchema = new Schema<IIbClickLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    brokerId: { type: Schema.Types.ObjectId, ref: "Broker", required: true },
    brokerLinkId: { type: Schema.Types.ObjectId, ref: "BrokerLink", required: true },
    ipHash: String,
    userAgent: String,
    referrer: String,
    clickedAt: { type: Date, default: () => new Date(), required: true },
  },
  { timestamps: false, collection: "ib_click_log" }
);

IbClickLogSchema.index({ brokerId: 1, clickedAt: -1 });
IbClickLogSchema.index({ userId: 1, clickedAt: -1 });
IbClickLogSchema.index({ brokerLinkId: 1, clickedAt: -1 });

export const IbClickLog: Model<IIbClickLog> =
  (mongoose.models.IbClickLog as Model<IIbClickLog>) ??
  mongoose.model<IIbClickLog>("IbClickLog", IbClickLogSchema);
