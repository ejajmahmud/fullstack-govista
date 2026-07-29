import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { CommissionService } from "@/lib/services/CommissionService";

const Body = z.object({ reason: z.string().min(1).max(300) });

export default withMethod(
  "POST",
  AuthGuards.withPermission("commissions.manage", async (req: NextApiRequest, res: NextApiResponse, session) => {
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    await Db.connect();
    try {
      await CommissionService.cancel(String(req.query.id), { id: session.user.id, email: session.user.email ?? "" }, parsed.data.reason);
      ApiResponse.ok(res, { done: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "COMMISSION_NOT_FOUND") return ApiResponse.error(res, code, "Komisi tidak ditemukan", 404);
      if (code === "ALREADY_PAID") return ApiResponse.error(res, code, "Komisi sudah dibayar", 409);
      throw err;
    }
  })
);
