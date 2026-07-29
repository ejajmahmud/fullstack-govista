import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { TradingReportService } from "@/lib/services/TradingReportService";

const Body = z.object({
  accountNumber: z.string().min(1),
  userId: z.string().min(1),
});

export default withMethod(
  "POST",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    const id = req.query.id;
    if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    await Db.connect();
    await TradingReportService.matchRowToUser(id, parsed.data.accountNumber, parsed.data.userId);
    ApiResponse.ok(res, { matched: true });
  })
);
