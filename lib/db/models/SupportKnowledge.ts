import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export interface ISupportKnowledge {
  title: string;
  content: string;
  category?: string;
  isActive: boolean;
  embedding: number[];
  embeddingModel?: string;
  embeddedAt?: Date;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type SupportKnowledgeDoc = HydratedDocument<ISupportKnowledge>;

const SupportKnowledgeSchema = new Schema<ISupportKnowledge>(
  {
    title: { type: String, required: true },
    content: { type: String, required: true },
    category: { type: String },
    isActive: { type: Boolean, default: true },
    embedding: { type: [Number], default: [] },
    embeddingModel: { type: String },
    embeddedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, collection: "support_knowledge" }
);

SupportKnowledgeSchema.index({ isActive: 1 });

export const SupportKnowledge: Model<ISupportKnowledge> =
  (mongoose.models.SupportKnowledge as Model<ISupportKnowledge>) ??
  mongoose.model<ISupportKnowledge>("SupportKnowledge", SupportKnowledgeSchema);
