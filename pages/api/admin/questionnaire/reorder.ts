import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { QuestionnaireAdminService } from "@/lib/services/QuestionnaireAdminService";

const Body = z.object({
  orderedIds: z.array(z.string().min(1)).min(1).max(200),
});

export default withMethod(
  "POST",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();
    await QuestionnaireAdminService.reorder(parsed.data.orderedIds);
    ApiResponse.ok(res, { reordered: parsed.data.orderedIds.length });
  })
);
