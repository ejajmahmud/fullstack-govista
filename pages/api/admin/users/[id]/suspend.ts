import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { UserAdminService } from "@/lib/services/UserAdminService";

const Body = z.object({ reason: z.string().max(500).optional() });

export default withMethod(
  "POST",
  AuthGuards.withPermission("users.manage", async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);

    const parsed = Body.safeParse(req.body ?? {});
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    try {
      await UserAdminService.suspend(
        { adminId: session.user.id, adminEmail: session.user.email ?? "" },
        id,
        parsed.data.reason
      );
      ApiResponse.ok(res, { suspended: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "USER_NOT_FOUND") return ApiResponse.notFound(res);
      if (code === "CANNOT_SUSPEND_ADMIN" || code === "ALREADY_SUSPENDED") {
        return ApiResponse.error(res, code, code, 409);
      }
      throw err;
    }
  })
);
