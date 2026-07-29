import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export interface IAgreementSequence {
  /** Format "YYYY-MM" — reset tiap bulan. */
  key: string;
  count: number;
  createdAt: Date;
  updatedAt: Date;
}

export type AgreementSequenceDoc = HydratedDocument<IAgreementSequence>;

const AgreementSequenceSchema = new Schema<IAgreementSequence>(
  {
    key: { type: String, required: true, unique: true },
    count: { type: Number, required: true, default: 0 },
  },
  { timestamps: true, collection: "agreement_sequence" }
);

export const AgreementSequence: Model<IAgreementSequence> =
  (mongoose.models.AgreementSequence as Model<IAgreementSequence>) ??
  mongoose.model<IAgreementSequence>("AgreementSequence", AgreementSequenceSchema);
