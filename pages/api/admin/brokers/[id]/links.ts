import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { BrokerService } from "@/lib/services/BrokerService";

const Body = z.object({
  packageId: z.string().optional(),
  ibCode: z.string().min(1).max(80),
  redirectUrl: z.string().url(),
  label: z.string().min(2).max(120),
  isActive: z.boolean().default(true),
});

export default withMethod(
  "POST",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    const id = req.query.id;
    if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();
    try {
      const r = await BrokerService.createLink({ brokerId: id, ...parsed.data });
      ApiResponse.ok(res, r, 201);
    } catch (err) {
      const code = (err as Error).message;
      if (code === "BROKER_NOT_FOUND") return ApiResponse.notFound(res);
      return ApiResponse.error(res, code, code, 400);
    }
  })
);
