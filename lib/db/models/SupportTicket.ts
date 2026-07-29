import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";
import {
  SUPPORT_TICKET_STATUSES,
  SUPPORT_TICKET_CATEGORIES,
  SUPPORT_TICKET_PRIORITIES,
  type SupportTicketStatus,
  type SupportTicketCategory,
  type SupportTicketPriority,
} from "@/lib/db/types";

export interface ISupportTicketCsat {
  rating: number;
  comment?: string;
  submittedAt: Date;
}

export interface ISupportTicket {
  ticketNo: string;
  userId: mongoose.Types.ObjectId;
  subject: string;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  assignedTo?: mongoose.Types.ObjectId;
  firstResponseAt?: Date;
  resolvedAt?: Date;
  closedAt?: Date;
  lastMessageAt: Date;
  lastReadByClientAt?: Date;
  lastReadByStaffAt?: Date;
  csat?: ISupportTicketCsat;
  botEnded: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type SupportTicketDoc = HydratedDocument<ISupportTicket>;

const CsatSchema = new Schema<ISupportTicketCsat>(
  {
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String },
    submittedAt: { type: Date, required: true },
  },
  { _id: false }
);

const SupportTicketSchema = new Schema<ISupportTicket>(
  {
    ticketNo: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    subject: { type: String, required: true },
    category: { type: String, enum: SUPPORT_TICKET_CATEGORIES, required: true },
    priority: { type: String, enum: SUPPORT_TICKET_PRIORITIES, default: "normal" },
    status: { type: String, enum: SUPPORT_TICKET_STATUSES, default: "bot", required: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: "User" },
    firstResponseAt: { type: Date },
    resolvedAt: { type: Date },
    closedAt: { type: Date },
    lastMessageAt: { type: Date, required: true },
    lastReadByClientAt: { type: Date },
    lastReadByStaffAt: { type: Date },
    csat: { type: CsatSchema },
    botEnded: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "support_ticket" }
);

SupportTicketSchema.index({ userId: 1, lastMessageAt: -1 });
SupportTicketSchema.index({ status: 1, lastMessageAt: -1 });
SupportTicketSchema.index({ assignedTo: 1, status: 1 });
SupportTicketSchema.index({ ticketNo: 1 }, { unique: true });

export const SupportTicket: Model<ISupportTicket> =
  (mongoose.models.SupportTicket as Model<ISupportTicket>) ??
  mongoose.model<ISupportTicket>("SupportTicket", SupportTicketSchema);
