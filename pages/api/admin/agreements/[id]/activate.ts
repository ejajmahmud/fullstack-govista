import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { AgreementAdminService } from "@/lib/services/AgreementAdminService";

export default withMethod(
  "POST",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    const id = req.query.id;
    if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);

    await Db.connect();

    try {
      await AgreementAdminService.activate(id);
      ApiResponse.ok(res, { activated: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "NOT_FOUND") return ApiResponse.notFound(res);
      throw err;
    }
  })
);
