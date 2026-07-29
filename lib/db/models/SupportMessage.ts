import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";
import {
  SUPPORT_MESSAGE_SENDER_ROLES,
  type SupportMessageSenderRole,
} from "@/lib/db/types";

export interface ISupportMessageAttachment {
  fileKey: string;
  mime: string;
  name: string;
  size: number;
}

export interface ISupportMessage {
  ticketId: mongoose.Types.ObjectId;
  senderRole: SupportMessageSenderRole;
  senderId?: mongoose.Types.ObjectId;
  body: string;
  attachments: ISupportMessageAttachment[];
  pending: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type SupportMessageDoc = HydratedDocument<ISupportMessage>;

const AttachmentSchema = new Schema<ISupportMessageAttachment>(
  {
    fileKey: { type: String, required: true },
    mime: { type: String, required: true },
    name: { type: String, required: true },
    size: { type: Number, required: true },
  },
  { _id: false }
);

const SupportMessageSchema = new Schema<ISupportMessage>(
  {
    ticketId: { type: Schema.Types.ObjectId, ref: "SupportTicket", required: true },
    senderRole: { type: String, enum: SUPPORT_MESSAGE_SENDER_ROLES, required: true },
    senderId: { type: Schema.Types.ObjectId, ref: "User" },
    body: { type: String, default: "" },
    attachments: { type: [AttachmentSchema], default: [] },
    pending: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "support_message" }
);

SupportMessageSchema.index({ ticketId: 1, createdAt: 1 });

export const SupportMessage: Model<ISupportMessage> =
  (mongoose.models.SupportMessage as Model<ISupportMessage>) ??
  mongoose.model<ISupportMessage>("SupportMessage", SupportMessageSchema);
