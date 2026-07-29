import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { UserAdminService } from "@/lib/services/UserAdminService";

const Body = z.object({ headCoordinatorId: z.string().min(1) });

export default withMethod(
  "POST",
  AuthGuards.withPermission("roles.manage", async (req: NextApiRequest, res: NextApiResponse, session) => {
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    await Db.connect();
    try {
      await UserAdminService.transferAgent(
        { adminId: session.user.id, adminEmail: session.user.email ?? "" },
        String(req.query.userId),
        parsed.data.headCoordinatorId
      );
      ApiResponse.ok(res, { done: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "AGENT_NOT_FOUND") return ApiResponse.error(res, code, "Agent tidak ditemukan", 404);
      if (code === "HEAD_COORDINATOR_INVALID") return ApiResponse.error(res, code, "Koordinator tidak valid", 400);
      throw err;
    }
  })
);
