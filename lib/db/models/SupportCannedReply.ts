import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export interface ISupportCannedReply {
  title: string;
  body: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type SupportCannedReplyDoc = HydratedDocument<ISupportCannedReply>;

const SupportCannedReplySchema = new Schema<ISupportCannedReply>(
  {
    title: { type: String, required: true },
    body: { type: String, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, collection: "support_canned_reply" }
);

export const SupportCannedReply: Model<ISupportCannedReply> =
  (mongoose.models.SupportCannedReply as Model<ISupportCannedReply>) ??
  mongoose.model<ISupportCannedReply>("SupportCannedReply", SupportCannedReplySchema);
