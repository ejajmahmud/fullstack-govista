import mongoose, { Schema, type Model, type HydratedDocument } from "mongoose";

export const QUESTION_CATEGORIES = [
  "trading_experience",
  "background_finance",
  "risk_appetite",
  "mandatory",
] as const;

export type QuestionCategory = (typeof QUESTION_CATEGORIES)[number];

export const INPUT_TYPES = ["single_choice", "multi_choice", "numeric", "text"] as const;
export type InputType = (typeof INPUT_TYPES)[number];

export interface QuestionOption {
  label: string;
  value: string;
  score: number;
}

export interface IQuestionnaireQuestion {
  order: number;
  category: QuestionCategory;
  questionText: string;
  inputType: InputType;
  options?: QuestionOption[];
  required: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type QuestionnaireQuestionDoc = HydratedDocument<IQuestionnaireQuestion>;

const OptionSchema = new Schema<QuestionOption>(
  {
    label: { type: String, required: true },
    value: { type: String, required: true },
    score: { type: Number, required: true, default: 0 },
  },
  { _id: false }
);

const QuestionnaireQuestionSchema = new Schema<IQuestionnaireQuestion>(
  {
    order: { type: Number, required: true },
    category: { type: String, enum: QUESTION_CATEGORIES, required: true },
    questionText: { type: String, required: true },
    inputType: { type: String, enum: INPUT_TYPES, required: true },
    options: { type: [OptionSchema], default: undefined },
    required: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: "questionnaire_question" }
);

QuestionnaireQuestionSchema.index({ isActive: 1, order: 1 });

export const QuestionnaireQuestion: Model<IQuestionnaireQuestion> =
  (mongoose.models.QuestionnaireQuestion as Model<IQuestionnaireQuestion>) ??
  mongoose.model<IQuestionnaireQuestion>("QuestionnaireQuestion", QuestionnaireQuestionSchema);
