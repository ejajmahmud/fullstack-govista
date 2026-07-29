import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";
import {
  PACKAGE_CONTENT_TYPES,
  SIGNAL_DIRECTIONS,
  SIGNAL_STATUSES,
  SIGNAL_OUTCOMES,
  type PackageContentType,
  type SignalDirection,
  type SignalStatus,
  type SignalOutcome,
} from "@/lib/db/types";

export {
  PACKAGE_CONTENT_TYPES,
  SIGNAL_DIRECTIONS,
  SIGNAL_STATUSES,
  SIGNAL_OUTCOMES,
};
export type { PackageContentType, SignalDirection, SignalStatus, SignalOutcome };

export interface ISignalResult {
  closedAt: Date;
  outcome: SignalOutcome;
  pips?: number;
  note?: string;
}

export interface ISignalDetail {
  pair: string;
  direction: SignalDirection;
  entry: number;
  stopLoss: number;
  takeProfit: number[];
  timeframe?: string;
  riskNote?: string;
  status: SignalStatus;
  result?: ISignalResult;
}

export interface IPackageContent {
  packageId: mongoose.Types.ObjectId;
  type: PackageContentType;
  title: string;
  body?: string;
  signal?: ISignalDetail;
  isPublished: boolean;
  publishedAt?: Date;
  archivedAt?: Date;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type PackageContentDoc = HydratedDocument<IPackageContent>;

const SignalResultSchema = new Schema<ISignalResult>(
  {
    closedAt: { type: Date, required: true },
    outcome: { type: String, enum: SIGNAL_OUTCOMES, required: true },
    pips: { type: Number },
    note: { type: String },
  },
  { _id: false }
);

const SignalDetailSchema = new Schema<ISignalDetail>(
  {
    pair: { type: String, required: true, trim: true, uppercase: true },
    direction: { type: String, enum: SIGNAL_DIRECTIONS, required: true },
    entry: { type: Number, required: true },
    stopLoss: { type: Number, required: true },
    takeProfit: { type: [Number], required: true, validate: (v: number[]) => v.length >= 1 },
    timeframe: { type: String, trim: true, uppercase: true },
    riskNote: { type: String },
    status: { type: String, enum: SIGNAL_STATUSES, required: true, default: "active" },
    result: { type: SignalResultSchema },
  },
  { _id: false }
);

const PackageContentSchema = new Schema<IPackageContent>(
  {
    packageId: {
      type: Schema.Types.ObjectId,
      ref: "ServicePackage",
      required: true,
    },
    type: { type: String, enum: PACKAGE_CONTENT_TYPES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String },
    signal: { type: SignalDetailSchema },
    isPublished: { type: Boolean, default: false, required: true },
    publishedAt: { type: Date },
    archivedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, collection: "package_content" }
);

PackageContentSchema.index({ packageId: 1, isPublished: 1, publishedAt: -1 });
PackageContentSchema.index({ packageId: 1, type: 1, isPublished: 1 });
PackageContentSchema.index({ "signal.status": 1, isPublished: 1 });

export const PackageContent: Model<IPackageContent> =
  (mongoose.models.PackageContent as Model<IPackageContent>) ??
  mongoose.model<IPackageContent>("PackageContent", PackageContentSchema);
