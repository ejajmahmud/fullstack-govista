import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { ReferralService } from "@/lib/services/ReferralService";

const Query = z.object({
  code: z.string().min(1).max(32),
  kind: z.enum(["agent", "head_coordinator", "client"]),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const parsed = Query.safeParse(req.query);
  if (!parsed.success) {
    return ApiResponse.validationError(res, parsed.error.flatten());
  }

  await Db.connect();

  if (parsed.data.kind === "client") {
    const owner = await ReferralService.resolveActiveByRoles(parsed.data.code, [
      "agent",
      "head_coordinator",
    ]);
    return ApiResponse.ok(res, {
      valid: Boolean(owner),
      ownerName: owner?.fullName ?? null,
      ownerRole: owner?.role ?? null,
    });
  }

  const owner = await ReferralService.resolveActiveByRole(parsed.data.code, parsed.data.kind);
  ApiResponse.ok(res, {
    valid: Boolean(owner),
    ownerName: owner?.fullName ?? null,
    ownerRole: owner ? parsed.data.kind : null,
  });
}

export default withMethod("GET", handler);
