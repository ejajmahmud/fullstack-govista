import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { InvoiceService } from "@/lib/services/InvoiceService";

export default withMethod(
  "POST",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    const id = req.query.id;
    if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    await Db.connect();
    try {
      const result = await InvoiceService.send(id);
      ApiResponse.ok(res, result);
    } catch (err) {
      const code = (err as Error).message;
      if (code === "INVOICE_NOT_FOUND" || code === "USER_NOT_FOUND") return ApiResponse.notFound(res);
      return ApiResponse.error(res, code, code, 409);
    }
  })
);
