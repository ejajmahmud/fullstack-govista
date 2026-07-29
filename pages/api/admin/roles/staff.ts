import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { UserAdminService } from "@/lib/services/UserAdminService";

const Body = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(8).max(20),
  role: z.enum(["customer_service", "head_coordinator"]),
});

export default withMethod(
  "POST",
  AuthGuards.withPermission("roles.manage", async (req: NextApiRequest, res: NextApiResponse, session) => {
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    await Db.connect();
    try {
      const out = await UserAdminService.createStaff(
        { adminId: session.user.id, adminEmail: session.user.email ?? "" },
        parsed.data
      );
      ApiResponse.ok(res, { userId: out.userId }, 201);
    } catch (err) {
      if ((err as Error).message === "EMAIL_TAKEN") return ApiResponse.error(res, "EMAIL_TAKEN", "Email sudah terdaftar", 409);
      throw err;
    }
  })
);
