import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { CommissionService } from "@/lib/services/CommissionService";

export default withMethod(
  "POST",
  AuthGuards.withPermission("commissions.manage", async (req: NextApiRequest, res: NextApiResponse, session) => {
    await Db.connect();
    try {
      await CommissionService.approve(String(req.query.id), {
        id: session.user.id,
        email: session.user.email ?? "",
      });
      ApiResponse.ok(res, { done: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "COMMISSION_NOT_FOUND") return ApiResponse.error(res, code, "Komisi tidak ditemukan", 404);
      if (code.startsWith("STATUS_NOT_PENDING")) return ApiResponse.error(res, "STATUS_NOT_PENDING", "Komisi tidak dalam status menunggu", 409);
      throw err;
    }
  })
);
