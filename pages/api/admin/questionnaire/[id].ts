import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { QuestionnaireAdminService } from "@/lib/services/QuestionnaireAdminService";
import { QUESTION_CATEGORIES, INPUT_TYPES } from "@/lib/db/types";

const OptionSchema = z.object({
  label: z.string().min(1).max(200),
  value: z.string().min(1).max(80),
  score: z.coerce.number(),
});

const PatchBody = z.object({
  category: z.enum(QUESTION_CATEGORIES).optional(),
  questionText: z.string().min(3).max(500).optional(),
  inputType: z.enum(INPUT_TYPES).optional(),
  options: z.array(OptionSchema).optional(),
  required: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

async function handler(
  req: import("next").NextApiRequest,
  res: import("next").NextApiResponse
) {
  const id = req.query.id;
  if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);

  await Db.connect();

  if (req.method === "GET") {
    const q = await QuestionnaireAdminService.getById(id);
    if (!q) return ApiResponse.notFound(res);
    return ApiResponse.ok(res, {
      id: String(q._id),
      order: q.order,
      category: q.category,
      questionText: q.questionText,
      inputType: q.inputType,
      options: q.options ?? null,
      required: q.required,
      isActive: q.isActive,
    });
  }

  if (req.method === "PATCH") {
    const parsed = PatchBody.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    try {
      await QuestionnaireAdminService.update(id, parsed.data);
      return ApiResponse.ok(res, { updated: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "NOT_FOUND") return ApiResponse.notFound(res);
      return ApiResponse.error(res, code, code, 400);
    }
  }

  // DELETE = soft archive
  try {
    await QuestionnaireAdminService.setActive(id, false);
    return ApiResponse.ok(res, { archived: true });
  } catch (err) {
    if ((err as Error).message === "NOT_FOUND") return ApiResponse.notFound(res);
    throw err;
  }
}

export default withMethod(["GET", "PATCH", "DELETE"], AuthGuards.withPermission("system.manage", handler));
