import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export const PACKAGE_TYPES = ["education", "signal", "ea", "combo"] as const;
export type PackageType = (typeof PACKAGE_TYPES)[number];

export interface IServicePackage {
  name: string;
  type: PackageType;
  description: string;
  imageKey?: string;
  price: number;
  currency: "IDR";
  durationDays: number;
  performanceFeePct?: number;
  /** Affiliate commission % override for this package. If not set, falls back to SystemConfig affiliate.default_commission_pct */
  affiliateCommissionPct?: number;
  headCoordinatorCommissionPct?: number;
  developerCommissionPct?: number;
  features: string[];
  isActive: boolean;
  /** WPA (Wakil Pialang) penanggung jawab; refs user_wpa. */
  responsiblePersonId: mongoose.Types.ObjectId;
  /** Kode nomenklatur, dipakai di perjanjian. Legacy default "000". */
  nomenclature: string;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type ServicePackageDoc = HydratedDocument<IServicePackage>;

const ServicePackageSchema = new Schema<IServicePackage>(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: PACKAGE_TYPES, required: true },
    description: { type: String, required: true },
    imageKey: String,
    price: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ["IDR"], default: "IDR", required: true },
    durationDays: { type: Number, required: true, min: 1 },
    performanceFeePct: { type: Number, min: 0, max: 100 },
    affiliateCommissionPct: { type: Number, min: 0, max: 100 },
    headCoordinatorCommissionPct: { type: Number, min: 0, max: 100 },
    developerCommissionPct: { type: Number, min: 0, max: 100 },
    features: { type: [String], default: [] },
    isActive: { type: Boolean, default: true, required: true },
    responsiblePersonId: { type: Schema.Types.ObjectId, ref: "UserWpa", required: true },
    nomenclature: { type: String, required: true, trim: true, default: "000" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "service_package" }
);

ServicePackageSchema.index({ isActive: 1, type: 1 });
ServicePackageSchema.index({ name: 1 });
ServicePackageSchema.index({ responsiblePersonId: 1 });
ServicePackageSchema.index({ nomenclature: 1 });

export const ServicePackage: Model<IServicePackage> =
  (mongoose.models.ServicePackage as Model<IServicePackage>) ??
  mongoose.model<IServicePackage>("ServicePackage", ServicePackageSchema);
