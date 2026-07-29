import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { QuestionnaireService } from "@/lib/services/QuestionnaireService";

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (_req, res) => {
    await Db.connect();
    const questions = await QuestionnaireService.listActive();
    // Strip option.score so client cannot reverse-engineer the scoring rubric
    const sanitized = questions.map((q) => ({
      _id: String(q._id),
      order: q.order,
      category: q.category,
      questionText: q.questionText,
      inputType: q.inputType,
      required: q.required,
      options: q.options?.map((o) => ({ label: o.label, value: o.value })) ?? [],
    }));
    ApiResponse.ok(res, { questions: sanitized });
  })
);
