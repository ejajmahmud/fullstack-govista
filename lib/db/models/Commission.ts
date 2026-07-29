import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";
import {
  COMMISSION_BENEFICIARY_TYPES,
  COMMISSION_STATUSES,
  type CommissionBeneficiaryType,
  type CommissionStatus,
} from "@/lib/db/types";

export interface ICommission {
  purchaseId: mongoose.Types.ObjectId;
  beneficiaryType: CommissionBeneficiaryType;
  beneficiaryUserId?: mongoose.Types.ObjectId;
  buyerUserId: mongoose.Types.ObjectId;
  agentId?: mongoose.Types.ObjectId;
  packageSnapshot: { name: string; type: string; price: number };
  grossAmount: number;
  ppnAmount: number;
  baseAmount: number;
  pct: number;
  amount: number;
  status: CommissionStatus;
  approvedAt?: Date;
  paidAt?: Date;
  paymentRef?: string;
  paymentProofKey?: string;
  cancelledAt?: Date;
  cancelledBy?: mongoose.Types.ObjectId;
  cancelReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type CommissionDoc = HydratedDocument<ICommission>;

const CommissionSchema = new Schema<ICommission>(
  {
    purchaseId: { type: Schema.Types.ObjectId, ref: "Purchase", required: true },
    beneficiaryType: { type: String, enum: COMMISSION_BENEFICIARY_TYPES, required: true },
    beneficiaryUserId: { type: Schema.Types.ObjectId, ref: "User" },
    buyerUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    agentId: { type: Schema.Types.ObjectId, ref: "User" },
    packageSnapshot: {
      name: { type: String, required: true },
      type: { type: String, required: true },
      price: { type: Number, required: true },
    },
    grossAmount: { type: Number, required: true },
    ppnAmount: { type: Number, required: true },
    baseAmount: { type: Number, required: true },
    pct: { type: Number, required: true, min: 0, max: 100 },
    amount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: COMMISSION_STATUSES, default: "pending", required: true },
    approvedAt: Date,
    paidAt: Date,
    paymentRef: String,
    paymentProofKey: String,
    cancelledAt: Date,
    cancelledBy: { type: Schema.Types.ObjectId, ref: "User" },
    cancelReason: String,
  },
  { timestamps: true, collection: "commission" }
);

CommissionSchema.index({ purchaseId: 1, beneficiaryType: 1 }, { unique: true });
CommissionSchema.index({ beneficiaryUserId: 1, status: 1 });
CommissionSchema.index({ status: 1, paidAt: -1 });

export const Commission: Model<ICommission> =
  (mongoose.models.Commission as Model<ICommission>) ??
  mongoose.model<ICommission>("Commission", CommissionSchema);
