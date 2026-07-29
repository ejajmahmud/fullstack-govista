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

const CreateBody = z.object({
  category: z.enum(QUESTION_CATEGORIES),
  questionText: z.string().min(3).max(500),
  inputType: z.enum(INPUT_TYPES),
  options: z.array(OptionSchema).optional(),
  required: z.boolean().default(true),
  isActive: z.boolean().default(true),
});

async function handler(
  req: import("next").NextApiRequest,
  res: import("next").NextApiResponse
) {
  await Db.connect();

  if (req.method === "GET") {
    const items = await QuestionnaireAdminService.list();
    return ApiResponse.ok(res, {
      items: items.map((q) => ({
        id: String(q._id),
        order: q.order,
        category: q.category,
        questionText: q.questionText,
        inputType: q.inputType,
        options: q.options ?? null,
        required: q.required,
        isActive: q.isActive,
      })),
    });
  }

  // POST
  const parsed = CreateBody.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  try {
    const r = await QuestionnaireAdminService.create(parsed.data);
    return ApiResponse.ok(res, r, 201);
  } catch (err) {
    return ApiResponse.error(res, (err as Error).message, (err as Error).message, 400);
  }
}

export default withMethod(["GET", "POST"], AuthGuards.withPermission("system.manage", handler));
