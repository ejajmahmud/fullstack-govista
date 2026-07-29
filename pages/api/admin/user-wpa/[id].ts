import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { UserWpaService } from "@/lib/services/UserWpaService";

const PatchBody = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().optional().or(z.literal("").transform(() => undefined)),
  licenseNumber: z.string().min(1).max(64),
  address: z.string().max(500).optional().or(z.literal("").transform(() => undefined)),
});

async function handler(
  req: import("next").NextApiRequest,
  res: import("next").NextApiResponse
) {
  const id = req.query.id;
  if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);

  await Db.connect();

  if (req.method === "GET") {
    const item = await UserWpaService.getById(id);
    if (!item) return ApiResponse.notFound(res);
    const managed = await UserWpaService.listManagedProducts(item._id);
    return ApiResponse.ok(res, {
      id: String(item._id),
      name: item.name,
      email: item.email ?? null,
      licenseNumber: item.licenseNumber ?? null,
      address: item.address ?? null,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      managedProducts: managed,
    });
  }

  // PATCH
  const parsed = PatchBody.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  try {
    await UserWpaService.update(id, parsed.data);
    return ApiResponse.ok(res, { updated: true });
  } catch (err) {
    const code = (err as Error).message;
    if (code === "NOT_FOUND") return ApiResponse.notFound(res);
    return ApiResponse.error(res, code, code, 400);
  }
}

export default withMethod(["GET", "PATCH"], AuthGuards.withPermission("system.manage", handler));
