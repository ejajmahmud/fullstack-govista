import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { QuestionnaireService } from "@/lib/services/QuestionnaireService";

const Body = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1),
        value: z.union([z.string(), z.array(z.string()), z.number()]),
      })
    )
    .min(1),
});

export default withMethod(
  "POST",
  AuthGuards.withAuth(async (req, res, session) => {
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    try {
      const result = await QuestionnaireService.submit(session.user.id, parsed.data.answers);
      ApiResponse.ok(res, { ...result, redirect: "/login?check_email=1" });
    } catch (err) {
      const code = (err as Error).message;
      if (code.startsWith("MISSING_ANSWER:")) {
        return ApiResponse.error(res, "MISSING_ANSWER", "Ada pertanyaan wajib yang belum dijawab", 400, {
          questionId: code.split(":")[1],
        });
      }
      if (code.startsWith("Cannot submit questionnaire")) {
        return ApiResponse.error(res, "WRONG_STATUS", code, 409);
      }
      throw err;
    }
  })
);
