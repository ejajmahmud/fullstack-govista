import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export const TRADING_REPORT_STATUSES = ["parsed", "applied", "rejected"] as const;
export type TradingReportStatus = (typeof TRADING_REPORT_STATUSES)[number];

export interface ITradingReportRow {
  /** Account holder name as appears in the report (best-effort match to user.fullName) */
  accountName: string;
  /** Trading account number; primary key for matching to user (via user-defined config later) */
  accountNumber: string;
  /** Current balance at end of period (IDR) */
  balance: number;
  /** High watermark — the highest prior balance subject to performance fee */
  highWatermark: number;
  /** Profit (balance - highWatermark, but only positive part) */
  profit: number;
  /** Optional matched userId after admin links */
  userId?: mongoose.Types.ObjectId;
  /** raw cells from Excel (debugging) */
  raw?: Record<string, unknown>;
}

export interface ITradingReport {
  fileKey: string;
  originalFilename: string;
  uploadedBy: mongoose.Types.ObjectId;
  periodStart: Date;
  periodEnd: Date;
  rows: ITradingReportRow[];
  rowCount: number;
  status: TradingReportStatus;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type TradingReportDoc = HydratedDocument<ITradingReport>;

const RowSchema = new Schema<ITradingReportRow>(
  {
    accountName: { type: String, required: true },
    accountNumber: { type: String, required: true },
    balance: { type: Number, required: true },
    highWatermark: { type: Number, required: true, default: 0 },
    profit: { type: Number, required: true, default: 0 },
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    raw: Schema.Types.Mixed,
  },
  { _id: false }
);

const TradingReportSchema = new Schema<ITradingReport>(
  {
    fileKey: { type: String, required: true },
    originalFilename: { type: String, required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    rows: { type: [RowSchema], default: [] },
    rowCount: { type: Number, required: true, default: 0 },
    status: { type: String, enum: TRADING_REPORT_STATUSES, default: "parsed", required: true },
    errorMessage: String,
  },
  { timestamps: true, collection: "trading_report" }
);

TradingReportSchema.index({ periodStart: 1, periodEnd: 1 });
TradingReportSchema.index({ status: 1, createdAt: -1 });

export const TradingReport: Model<ITradingReport> =
  (mongoose.models.TradingReport as Model<ITradingReport>) ??
  mongoose.model<ITradingReport>("TradingReport", TradingReportSchema);
