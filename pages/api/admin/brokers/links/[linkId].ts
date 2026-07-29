import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { BrokerService } from "@/lib/services/BrokerService";

const Body = z.object({
  packageId: z.string().optional(),
  ibCode: z.string().min(1).max(80).optional(),
  redirectUrl: z.string().url().optional(),
  label: z.string().min(2).max(120).optional(),
  isActive: z.boolean().optional(),
});

async function handler(
  req: import("next").NextApiRequest,
  res: import("next").NextApiResponse
) {
  const linkId = req.query.linkId;
  if (typeof linkId !== "string") return ApiResponse.error(res, "INVALID_PARAM", "linkId required", 400);

  await Db.connect();

  if (req.method === "PATCH") {
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    try {
      await BrokerService.updateLink(linkId, parsed.data);
      return ApiResponse.ok(res, { updated: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "NOT_FOUND") return ApiResponse.notFound(res);
      return ApiResponse.error(res, code, code, 400);
    }
  }

  // DELETE = hard delete (links are admin-managed and benign)
  try {
    await BrokerService.deleteLink(linkId);
    return ApiResponse.ok(res, { deleted: true });
  } catch (err) {
    if ((err as Error).message === "NOT_FOUND") return ApiResponse.notFound(res);
    throw err;
  }
}

export default withMethod(["PATCH", "DELETE"], AuthGuards.withPermission("system.manage", handler));
