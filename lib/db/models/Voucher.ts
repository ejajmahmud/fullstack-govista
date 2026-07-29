import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export interface IVoucher {
  /** Uppercased redemption code — what users type. Also displayed as the "name". */
  code: string;
  discountPct: number;
  /** When true, packageIds is ignored — voucher applies to any package. */
  appliesToAllPackages: boolean;
  packageIds: mongoose.Types.ObjectId[];
  validFrom: Date;
  validUntil: Date;
  isActive: boolean;
  usageCount: number;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type VoucherDoc = HydratedDocument<IVoucher>;

const VoucherSchema = new Schema<IVoucher>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    discountPct: { type: Number, required: true, min: 1, max: 100 },
    appliesToAllPackages: { type: Boolean, default: false, required: true },
    packageIds: [{ type: Schema.Types.ObjectId, ref: "ServicePackage" }],
    validFrom: { type: Date, required: true },
    validUntil: { type: Date, required: true },
    isActive: { type: Boolean, default: true, required: true },
    usageCount: { type: Number, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "voucher" }
);

VoucherSchema.index({ isActive: 1, validUntil: 1 });
VoucherSchema.index({ packageIds: 1 });

export const Voucher: Model<IVoucher> =
  (mongoose.models.Voucher as Model<IVoucher>) ??
  mongoose.model<IVoucher>("Voucher", VoucherSchema);
