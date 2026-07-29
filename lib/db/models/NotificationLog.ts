import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export const NOTIF_CHANNELS = ["email", "whatsapp"] as const;
export type NotificationChannel = (typeof NOTIF_CHANNELS)[number];

export const NOTIF_STATUSES = ["queued", "sent", "failed"] as const;
export type NotificationStatus = (typeof NOTIF_STATUSES)[number];

export interface INotificationLog {
  userId?: mongoose.Types.ObjectId;
  channel: NotificationChannel;
  topic: string;
  to: string;
  subject?: string;
  body: string;
  status: NotificationStatus;
  providerRef?: string;
  error?: string;
  sentAt?: Date;
  createdAt: Date;
}

export type NotificationLogDoc = HydratedDocument<INotificationLog>;

const NotificationLogSchema = new Schema<INotificationLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    channel: { type: String, enum: NOTIF_CHANNELS, required: true },
    topic: { type: String, required: true },
    to: { type: String, required: true },
    subject: String,
    body: { type: String, required: true },
    status: { type: String, enum: NOTIF_STATUSES, required: true, default: "queued" },
    providerRef: String,
    error: String,
    sentAt: Date,
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "notification_log" }
);

NotificationLogSchema.index({ userId: 1, createdAt: -1 });
NotificationLogSchema.index({ status: 1, createdAt: 1 });

export const NotificationLog: Model<INotificationLog> =
  (mongoose.models.NotificationLog as Model<INotificationLog>) ??
  mongoose.model<INotificationLog>("NotificationLog", NotificationLogSchema);
