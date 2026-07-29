import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export const SIM_BILL_STATUSES = ["pending", "paid", "failed", "expired"] as const;
export type SimBillStatus = (typeof SIM_BILL_STATUSES)[number];

export interface ISimFlipBill {
  billId: string;
  externalId: string;
  amount: number;
  status: SimBillStatus;
  callbackUrl: string;
  successRedirect?: string;
  paidAt?: Date;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type SimFlipBillDoc = HydratedDocument<ISimFlipBill>;

const SimFlipBillSchema = new Schema<ISimFlipBill>(
  {
    billId: { type: String, required: true, unique: true },
    externalId: { type: String, required: true },
    amount: { type: Number, required: true },
    status: { type: String, enum: SIM_BILL_STATUSES, default: "pending", required: true },
    callbackUrl: { type: String, required: true },
    successRedirect: String,
    paidAt: Date,
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, collection: "sim_flip_bill" }
);

SimFlipBillSchema.index({ status: 1, createdAt: -1 });

export const SimFlipBill: Model<ISimFlipBill> =
  (mongoose.models.SimFlipBill as Model<ISimFlipBill>) ??
  mongoose.model<ISimFlipBill>("SimFlipBill", SimFlipBillSchema);
