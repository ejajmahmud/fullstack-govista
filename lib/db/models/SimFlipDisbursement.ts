import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export const SIM_DISBURSEMENT_STATUSES = ["pending", "completed", "failed"] as const;
export type SimDisbursementStatus = (typeof SIM_DISBURSEMENT_STATUSES)[number];

export interface ISimFlipDisbursement {
  disbursementId: string;
  externalId: string;
  amount: number;
  beneficiaryAccountNumber: string;
  beneficiaryBank: string;
  beneficiaryName: string;
  status: SimDisbursementStatus;
  callbackUrl?: string;
  completedAt?: Date;
  failureReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type SimFlipDisbursementDoc = HydratedDocument<ISimFlipDisbursement>;

const SimFlipDisbursementSchema = new Schema<ISimFlipDisbursement>(
  {
    disbursementId: { type: String, required: true, unique: true },
    externalId: { type: String, required: true },
    amount: { type: Number, required: true },
    beneficiaryAccountNumber: { type: String, required: true },
    beneficiaryBank: { type: String, required: true },
    beneficiaryName: { type: String, required: true },
    status: {
      type: String,
      enum: SIM_DISBURSEMENT_STATUSES,
      default: "pending",
      required: true,
    },
    callbackUrl: String,
    completedAt: Date,
    failureReason: String,
  },
  { timestamps: true, collection: "sim_flip_disbursement" }
);

SimFlipDisbursementSchema.index({ status: 1, createdAt: -1 });

export const SimFlipDisbursement: Model<ISimFlipDisbursement> =
  (mongoose.models.SimFlipDisbursement as Model<ISimFlipDisbursement>) ??
  mongoose.model<ISimFlipDisbursement>("SimFlipDisbursement", SimFlipDisbursementSchema);
