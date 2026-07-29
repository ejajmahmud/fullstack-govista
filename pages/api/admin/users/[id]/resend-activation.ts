import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { UserAdminService } from "@/lib/services/UserAdminService";

export default withMethod(
  "POST",
  AuthGuards.withPermission("users.manage", async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);

    await Db.connect();

    try {
      await UserAdminService.resendActivation(
        { adminId: session.user.id, adminEmail: session.user.email ?? "" },
        id
      );
      ApiResponse.ok(res, { resent: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "USER_NOT_FOUND") return ApiResponse.notFound(res);
      if (code === "NOT_PENDING_ACTIVATION") return ApiResponse.error(res, code, code, 409);
      throw err;
    }
  })
);
