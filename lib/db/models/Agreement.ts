import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";
import { AGREEMENT_KINDS, type AgreementKind } from "@/lib/db/types";

export { AGREEMENT_KINDS };
export type { AgreementKind };

/**
 * Where this agreement is bound:
 *  - registration: shown + accepted at /register (plain checkbox)
 *
 * Note: "purchase" purpose retired di v2 — purchase agreement sekarang pakai
 * docx template (lib/pdf/templates/perjanjian-jasa-vpb.docx), bukan Agreement
 * collection. Versi di-track via TEMPLATE_VERSION constant.
 */
export const AGREEMENT_PURPOSES = ["registration"] as const;
export type AgreementPurpose = (typeof AGREEMENT_PURPOSES)[number];

export interface IAgreement {
  version: string;
  title: string;
  body: string;
  isActive: boolean;
  purpose: AgreementPurpose;
  kind: AgreementKind;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type AgreementDoc = HydratedDocument<IAgreement>;

const AgreementSchema = new Schema<IAgreement>(
  {
    version: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    isActive: { type: Boolean, default: false, index: true },
    purpose: {
      type: String,
      enum: AGREEMENT_PURPOSES,
      default: "registration",
      required: true,
      index: true,
    },
    kind: {
      type: String,
      enum: AGREEMENT_KINDS,
      default: "legacy",
      required: true,
      index: true,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "agreement" }
);

// Compound index supaya fetch "agreement aktif per kind" cepat.
AgreementSchema.index({ kind: 1, isActive: 1 });

// Unique per (kind, version) — sebelumnya `version` saja unique, tapi setelah
// split jadi tos vs privacy keduanya pakai "v1.0" dengan kind berbeda.
AgreementSchema.index({ kind: 1, version: 1 }, { unique: true });

export const Agreement: Model<IAgreement> =
  (mongoose.models.Agreement as Model<IAgreement>) ??
  mongoose.model<IAgreement>("Agreement", AgreementSchema);
