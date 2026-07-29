import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export interface ResponseAnswer {
  questionId: mongoose.Types.ObjectId;
  questionTextSnapshot: string;
  value: string | string[] | number;
  score: number;
}

export interface IQuestionnaireResponse {
  userId: mongoose.Types.ObjectId;
  answers: ResponseAnswer[];
  totalScore: number;
  category: "conservative" | "moderate" | "aggressive";
  submittedAt: Date;
}

export type QuestionnaireResponseDoc = HydratedDocument<IQuestionnaireResponse>;

const AnswerSchema = new Schema<ResponseAnswer>(
  {
    questionId: { type: Schema.Types.ObjectId, ref: "QuestionnaireQuestion", required: true },
    questionTextSnapshot: { type: String, required: true },
    value: { type: Schema.Types.Mixed, required: true },
    score: { type: Number, required: true, default: 0 },
  },
  { _id: false }
);

const QuestionnaireResponseSchema = new Schema<IQuestionnaireResponse>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    answers: { type: [AnswerSchema], required: true },
    totalScore: { type: Number, required: true },
    category: { type: String, enum: ["conservative", "moderate", "aggressive"], required: true },
    submittedAt: { type: Date, required: true, default: () => new Date() },
  },
  { collection: "questionnaire_response" }
);

QuestionnaireResponseSchema.index({ userId: 1, submittedAt: -1 });

export const QuestionnaireResponse: Model<IQuestionnaireResponse> =
  (mongoose.models.QuestionnaireResponse as Model<IQuestionnaireResponse>) ??
  mongoose.model<IQuestionnaireResponse>("QuestionnaireResponse", QuestionnaireResponseSchema);
