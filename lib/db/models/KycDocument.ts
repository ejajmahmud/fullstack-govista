import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export const KYC_DOC_TYPES = ["ktp", "selfie"] as const;
export type KycDocType = (typeof KYC_DOC_TYPES)[number];

export const KYC_DOC_STATUSES = [
  "pending_review",
  "approved",
  "rejected",
  "superseded",
] as const;
export type KycDocStatus = (typeof KYC_DOC_STATUSES)[number];

export interface IKycDocument {
  userId: mongoose.Types.ObjectId;
  docType: KycDocType;
  fileKey: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  status: KycDocStatus;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  rejectionReason?: string;
  uploadedAt: Date;
}

export type KycDocumentDoc = HydratedDocument<IKycDocument>;

const KycDocumentSchema = new Schema<IKycDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    docType: { type: String, enum: KYC_DOC_TYPES, required: true },
    fileKey: { type: String, required: true },
    originalFilename: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    status: {
      type: String,
      enum: KYC_DOC_STATUSES,
      default: "pending_review",
      required: true,
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedAt: Date,
    rejectionReason: String,
    uploadedAt: { type: Date, default: () => new Date(), required: true },
  },
  { timestamps: false, collection: "kyc_document" }
);

KycDocumentSchema.index({ userId: 1, docType: 1, status: 1 });
KycDocumentSchema.index({ status: 1, uploadedAt: 1 });

export const KycDocument: Model<IKycDocument> =
  (mongoose.models.KycDocument as Model<IKycDocument>) ??
  mongoose.model<IKycDocument>("KycDocument", KycDocumentSchema);
