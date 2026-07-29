import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export const SIM_PRIVY_DOC_STATUSES = [
  "sent",
  "viewed",
  "signed",
  "expired",
  "rejected",
] as const;
export type SimPrivyDocStatus = (typeof SIM_PRIVY_DOC_STATUSES)[number];

export interface ISimPrivySigner {
  email: string;
  name: string;
  signedAt?: Date;
  signingToken: string;
}

export interface ISimPrivyDoc {
  docId: string;
  templateName: string;
  variables: Record<string, unknown>;
  signers: ISimPrivySigner[];
  fileKey?: string;
  status: SimPrivyDocStatus;
  callbackUrl: string;
  expiresAt: Date;
  signedAt?: Date;
  /** Optional link back to the purchase that triggered this signing flow */
  purchaseId?: mongoose.Types.ObjectId;
  /** Optional link back to the user who is signing */
  userId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type SimPrivyDocDoc = HydratedDocument<ISimPrivyDoc>;

const SignerSchema = new Schema<ISimPrivySigner>(
  {
    email: { type: String, required: true },
    name: { type: String, required: true },
    signedAt: Date,
    signingToken: { type: String, required: true },
  },
  { _id: false }
);

const SimPrivyDocSchema = new Schema<ISimPrivyDoc>(
  {
    docId: { type: String, required: true, unique: true },
    templateName: { type: String, required: true },
    variables: { type: Schema.Types.Mixed, default: {} },
    signers: { type: [SignerSchema], default: [] },
    fileKey: String,
    status: {
      type: String,
      enum: SIM_PRIVY_DOC_STATUSES,
      default: "sent",
      required: true,
    },
    callbackUrl: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    signedAt: Date,
    purchaseId: { type: Schema.Types.ObjectId, ref: "Purchase", index: true, sparse: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", index: true, sparse: true },
  },
  { timestamps: true, collection: "sim_privy_doc" }
);

SimPrivyDocSchema.index({ status: 1, createdAt: -1 });

export const SimPrivyDoc: Model<ISimPrivyDoc> =
  (mongoose.models.SimPrivyDoc as Model<ISimPrivyDoc>) ??
  mongoose.model<ISimPrivyDoc>("SimPrivyDoc", SimPrivyDocSchema);
