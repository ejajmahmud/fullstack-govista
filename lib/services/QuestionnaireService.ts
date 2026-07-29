import type { Types } from "mongoose";
import {
  QuestionnaireQuestion,
  QuestionnaireResponse,
  User,
  type ResponseAnswer,
} from "@/lib/db/models";
import { SystemConfigService } from "./SystemConfigService";
import { ActivationService } from "./ActivationService";

type SubmittedAnswer = {
  questionId: string;
  value: string | string[] | number;
};

type Thresholds = { moderate: number; aggressive: number };

const DEFAULT_THRESHOLDS: Thresholds = { moderate: 30, aggressive: 60 };

export class QuestionnaireService {
  static async listActive() {
    return QuestionnaireQuestion.find({ isActive: true }).sort({ order: 1 }).lean();
  }

  static async submit(
    userId: Types.ObjectId | string,
    answers: SubmittedAnswer[]
  ): Promise<{ totalScore: number; category: "conservative" | "moderate" | "aggressive" }> {
    const user = await User.findById(userId);
    if (!user) throw new Error("USER_NOT_FOUND");
    if (user.status !== "pending_questionnaire") {
      throw new Error(`Cannot submit questionnaire for status=${user.status}`);
    }

    const questions = await QuestionnaireQuestion.find({ isActive: true }).lean();
    const qById = new Map(questions.map((q) => [String(q._id), q]));

    // Validate every required question is answered
    const submittedIds = new Set(answers.map((a) => a.questionId));
    for (const q of questions) {
      if (q.required && !submittedIds.has(String(q._id))) {
        throw new Error(`MISSING_ANSWER:${String(q._id)}`);
      }
    }

    const built: ResponseAnswer[] = [];
    let totalScore = 0;

    for (const a of answers) {
      const q = qById.get(a.questionId);
      if (!q) continue; // ignore stale/unknown questions

      let score = 0;
      if (q.inputType === "single_choice" && typeof a.value === "string" && q.options) {
        const opt = q.options.find((o) => o.value === a.value);
        if (opt) score = opt.score;
      } else if (q.inputType === "multi_choice" && Array.isArray(a.value) && q.options) {
        for (const v of a.value) {
          const opt = q.options.find((o) => o.value === v);
          if (opt) score += opt.score;
        }
      }
      // numeric / text contribute 0 unless we add scoring rules later

      totalScore += score;
      built.push({
        questionId: q._id as Types.ObjectId,
        questionTextSnapshot: q.questionText,
        value: a.value,
        score,
      });
    }

    const thresholds =
      (await SystemConfigService.get<Thresholds>("risk_score.thresholds")) ?? DEFAULT_THRESHOLDS;

    const category: "conservative" | "moderate" | "aggressive" =
      totalScore < thresholds.moderate
        ? "conservative"
        : totalScore < thresholds.aggressive
          ? "moderate"
          : "aggressive";

    await QuestionnaireResponse.create({
      userId: user._id,
      answers: built,
      totalScore,
      category,
      submittedAt: new Date(),
    });

    user.status = "pending_activation";
    user.questionnaireSubmittedAt = new Date();
    user.riskScore = totalScore;
    user.riskCategory = category;
    await user.save();

    // Send activation email (non-blocking on caller's perspective in the sense that
    // the status is already updated; but we throw if it fails so the caller can retry).
    await ActivationService.issueAndSend(user._id);

    return { totalScore, category };
  }
}
