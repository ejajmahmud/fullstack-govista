import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export const INVOICE_STATUSES = [
  "draft",
  "pending_approval",
  "approved",
  "sent",
  "paid",
  "cancelled",
  "expired",
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export interface IInvoiceLineItem {
  description: string;
  amount: number;
}

export interface IInvoice {
  invoiceNo: string;
  userId: mongoose.Types.ObjectId;
  reportId?: mongoose.Types.ObjectId;
  /** Account number from trading report this invoice is based on */
  tradingAccountNumber?: string;
  periodStart: Date;
  periodEnd: Date;
  lineItems: IInvoiceLineItem[];
  /** Sum of line items (before tax) */
  subtotal: number;
  taxes: {
    ppnPct: number;
    ppnAmount: number;
    pphPct: number;
    pphAmount: number;
  };
  total: number;
  status: InvoiceStatus;
  approvedBy?: mongoose.Types.ObjectId;
  approvedAt?: Date;
  sentAt?: Date;
  /** Payment window: 24h after sent (config-driven) */
  dueDate?: Date;
  paidAt?: Date;
  cancelReason?: string;
  pdfFileKey?: string;
  /** Flip bill linking this invoice to a payment */
  flip?: {
    mode: "simulator" | "real";
    billId?: string;
    paymentUrl?: string;
    paymentMethod?: "va" | "qris";
  };
  createdAt: Date;
  updatedAt: Date;
}

export type InvoiceDoc = HydratedDocument<IInvoice>;

const LineItemSchema = new Schema<IInvoiceLineItem>(
  { description: { type: String, required: true }, amount: { type: Number, required: true } },
  { _id: false }
);

const InvoiceSchema = new Schema<IInvoice>(
  {
    invoiceNo: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    reportId: { type: Schema.Types.ObjectId, ref: "TradingReport" },
    tradingAccountNumber: String,
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    lineItems: { type: [LineItemSchema], required: true },
    subtotal: { type: Number, required: true },
    taxes: {
      ppnPct: { type: Number, required: true },
      ppnAmount: { type: Number, required: true },
      pphPct: { type: Number, required: true },
      pphAmount: { type: Number, required: true },
    },
    total: { type: Number, required: true },
    status: { type: String, enum: INVOICE_STATUSES, default: "draft", required: true },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    approvedAt: Date,
    sentAt: Date,
    dueDate: Date,
    paidAt: Date,
    cancelReason: String,
    pdfFileKey: String,
    flip: {
      mode: { type: String, enum: ["simulator", "real"] },
      billId: String,
      paymentUrl: String,
      paymentMethod: { type: String, enum: ["va", "qris"] },
    },
  },
  { timestamps: true, collection: "invoice" }
);

InvoiceSchema.index({ userId: 1, status: 1, createdAt: -1 });
InvoiceSchema.index({ status: 1, dueDate: 1 });
InvoiceSchema.index({ "flip.billId": 1 }, { sparse: true });

export const Invoice: Model<IInvoice> =
  (mongoose.models.Invoice as Model<IInvoice>) ??
  mongoose.model<IInvoice>("Invoice", InvoiceSchema);
