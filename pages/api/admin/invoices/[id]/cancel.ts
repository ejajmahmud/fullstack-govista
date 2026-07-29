import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { InvoiceService } from "@/lib/services/InvoiceService";

const Body = z.object({ reason: z.string().min(2).max(500) });

export default withMethod(
  "POST",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    const id = req.query.id;
    if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    await Db.connect();
    try {
      await InvoiceService.cancel(id, parsed.data.reason);
      ApiResponse.ok(res, { cancelled: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "INVOICE_NOT_FOUND") return ApiResponse.notFound(res);
      return ApiResponse.error(res, code, code, 409);
    }
  })
);
