import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export interface ISystemConfig {
  key: string;
  value: unknown;
  description?: string;
  updatedBy?: mongoose.Types.ObjectId;
  updatedAt: Date;
  createdAt: Date;
}

export type SystemConfigDoc = HydratedDocument<ISystemConfig>;

const SystemConfigSchema = new Schema<ISystemConfig>(
  {
    key: { type: String, required: true, unique: true },
    value: { type: Schema.Types.Mixed, required: true },
    description: String,
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "system_config" }
);

export const SystemConfig: Model<ISystemConfig> =
  (mongoose.models.SystemConfig as Model<ISystemConfig>) ??
  mongoose.model<ISystemConfig>("SystemConfig", SystemConfigSchema);
