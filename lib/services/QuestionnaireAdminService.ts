import {
  QuestionnaireQuestion,
  type IQuestionnaireQuestion,
  type InputType,
  type QuestionCategory,
  type QuestionOption,
} from "@/lib/db/models";

export type QuestionInput = {
  category: QuestionCategory;
  questionText: string;
  inputType: InputType;
  options?: QuestionOption[];
  required: boolean;
  isActive: boolean;
};

export class QuestionnaireAdminService {
  static async list() {
    return QuestionnaireQuestion.find({}).sort({ order: 1 }).lean();
  }

  static async getById(id: string) {
    return QuestionnaireQuestion.findById(id).lean();
  }

  static async create(input: QuestionInput): Promise<{ id: string }> {
    this.validate(input);
    const last = await QuestionnaireQuestion.findOne({}).sort({ order: -1 }).lean();
    const nextOrder = (last?.order ?? 0) + 1;
    const doc = await QuestionnaireQuestion.create({
      ...input,
      order: nextOrder,
      options: this.normalizeOptions(input),
    });
    return { id: String(doc._id) };
  }

  static async update(id: string, input: Partial<QuestionInput>): Promise<void> {
    if (input.questionText !== undefined && !input.questionText.trim()) {
      throw new Error("QUESTION_TEXT_REQUIRED");
    }

    const update: Partial<IQuestionnaireQuestion> = {};
    if (input.category !== undefined) update.category = input.category;
    if (input.questionText !== undefined) update.questionText = input.questionText;
    if (input.inputType !== undefined) update.inputType = input.inputType;
    if (input.required !== undefined) update.required = input.required;
    if (input.isActive !== undefined) update.isActive = input.isActive;

    if (input.options !== undefined || input.inputType !== undefined) {
      const merged = await this.mergeForOptionNormalize(id, input);
      update.options = this.normalizeOptions(merged);
    }

    if (update.questionText || update.inputType || update.options) {
      // Re-validate the merged shape so we don't end up with choice w/o options
      const merged = await this.mergeForOptionNormalize(id, input);
      this.validate({
        category: merged.category,
        questionText: merged.questionText,
        inputType: merged.inputType,
        options: merged.options,
        required: merged.required,
        isActive: merged.isActive,
      });
    }

    const r = await QuestionnaireQuestion.updateOne({ _id: id }, { $set: update });
    if (r.matchedCount === 0) throw new Error("NOT_FOUND");
  }

  static async setActive(id: string, isActive: boolean): Promise<void> {
    const r = await QuestionnaireQuestion.updateOne({ _id: id }, { $set: { isActive } });
    if (r.matchedCount === 0) throw new Error("NOT_FOUND");
  }

  /**
   * Bulk reorder. Accepts the array of question ids in the desired order;
   * assigns 1..N to each. Atomicity: bulkWrite in one round trip.
   */
  static async reorder(orderedIds: string[]): Promise<void> {
    if (orderedIds.length === 0) return;
    const ops = orderedIds.map((id, idx) => ({
      updateOne: {
        filter: { _id: id },
        update: { $set: { order: idx + 1 } },
      },
    }));
    await QuestionnaireQuestion.bulkWrite(ops);
  }

  private static validate(input: QuestionInput) {
    if (!input.questionText?.trim()) throw new Error("QUESTION_TEXT_REQUIRED");
    if (input.inputType === "single_choice" || input.inputType === "multi_choice") {
      if (!input.options || input.options.length < 2) {
        throw new Error("OPTIONS_MIN_2_REQUIRED");
      }
      const values = new Set<string>();
      for (const o of input.options) {
        if (!o.label?.trim()) throw new Error("OPTION_LABEL_REQUIRED");
        if (!o.value?.trim()) throw new Error("OPTION_VALUE_REQUIRED");
        if (values.has(o.value)) throw new Error(`OPTION_VALUE_DUPLICATE:${o.value}`);
        values.add(o.value);
        if (typeof o.score !== "number" || Number.isNaN(o.score)) {
          throw new Error("OPTION_SCORE_INVALID");
        }
      }
    }
  }

  private static normalizeOptions(input: Partial<QuestionInput>): QuestionOption[] | undefined {
    if (input.inputType === "single_choice" || input.inputType === "multi_choice") {
      return (input.options ?? []).map((o) => ({
        label: o.label.trim(),
        value: o.value.trim(),
        score: Number(o.score),
      }));
    }
    return undefined;
  }

  /**
   * Merge a partial update with the current persisted doc so we can
   * validate / normalize against the resulting shape.
   */
  private static async mergeForOptionNormalize(
    id: string,
    patch: Partial<QuestionInput>
  ): Promise<QuestionInput> {
    const cur = await QuestionnaireQuestion.findById(id).lean();
    if (!cur) throw new Error("NOT_FOUND");
    return {
      category: patch.category ?? cur.category,
      questionText: patch.questionText ?? cur.questionText,
      inputType: patch.inputType ?? cur.inputType,
      options: patch.options ?? cur.options,
      required: patch.required ?? cur.required,
      isActive: patch.isActive ?? cur.isActive,
    };
  }
}
