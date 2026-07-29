import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { UserAdminService } from "@/lib/services/UserAdminService";

const Body = z.object({
  role: z.enum(["user", "agent", "head_coordinator", "customer_service", "super_admin"]),
  headCoordinatorId: z.string().optional(),
});

const ERR: Record<string, [number, string]> = {
  USER_NOT_FOUND: [404, "Pengguna tidak ditemukan"],
  LAST_SUPER_ADMIN: [409, "Tidak bisa menurunkan super admin terakhir"],
  HEAD_COORDINATOR_REQUIRED: [400, "Agent wajib memiliki koordinator"],
  HEAD_COORDINATOR_INVALID: [400, "Koordinator tidak valid"],
};

export default withMethod(
  "POST",
  AuthGuards.withPermission("roles.manage", async (req: NextApiRequest, res: NextApiResponse, session) => {
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    await Db.connect();
    try {
      await UserAdminService.changeRole(
        { adminId: session.user.id, adminEmail: session.user.email ?? "" },
        String(req.query.userId),
        parsed.data.role,
        { headCoordinatorId: parsed.data.headCoordinatorId }
      );
      ApiResponse.ok(res, { done: true });
    } catch (err) {
      const code = (err as Error).message;
      if (ERR[code]) return ApiResponse.error(res, code, ERR[code][1], ERR[code][0]);
      throw err;
    }
  })
);
