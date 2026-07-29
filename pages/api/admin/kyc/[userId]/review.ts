import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { KycReviewService } from "@/lib/services/KycReviewService";
import { KYC_DOC_TYPES, type KycDocType } from "@/lib/db/models";

const Body = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("approve") }),
  z.object({
    decision: z.literal("reject"),
    rejectedDocTypes: z.array(z.enum(KYC_DOC_TYPES)).min(1),
    reason: z.string().min(5).max(1000),
  }),
]);

export default withMethod(
  "POST",
  AuthGuards.withPermission("kyc.review", async (req, res, session) => {
    const userId = req.query.userId;
    if (typeof userId !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "userId required", 400);
    }

    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    try {
      if (parsed.data.decision === "approve") {
        await KycReviewService.approve({
          adminId: session.user.id,
          adminEmail: session.user.email ?? "",
          targetUserId: userId,
        });
        return ApiResponse.ok(res, { decision: "approve", userId });
      }
      await KycReviewService.reject({
        adminId: session.user.id,
        adminEmail: session.user.email ?? "",
        targetUserId: userId,
        rejectedDocTypes: parsed.data.rejectedDocTypes as KycDocType[],
        reason: parsed.data.reason,
      });
      return ApiResponse.ok(res, { decision: "reject", userId });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "USER_NOT_FOUND") return ApiResponse.notFound(res);
      if (code.startsWith("STATUS_NOT_REVIEWABLE")) {
        return ApiResponse.error(res, "STATUS_NOT_REVIEWABLE", code, 409);
      }
      if (code === "NO_DOCS_REJECTED" || code === "REASON_REQUIRED") {
        return ApiResponse.error(res, code, code, 400);
      }
      throw err;
    }
  })
);
