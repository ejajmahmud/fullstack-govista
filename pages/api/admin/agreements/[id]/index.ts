import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { AgreementAdminService } from "@/lib/services/AgreementAdminService";

const PatchBody = z.object({
  version: z.string().min(1).max(20).optional(),
  title: z.string().min(3).max(200).optional(),
  body: z.string().min(50).max(100_000).optional(),
});

async function handler(
  req: import("next").NextApiRequest,
  res: import("next").NextApiResponse
) {
  const id = req.query.id;
  if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);

  await Db.connect();

  if (req.method === "GET") {
    const a = await AgreementAdminService.getById(id);
    if (!a) return ApiResponse.notFound(res);
    return ApiResponse.ok(res, {
      id: String(a._id),
      version: a.version,
      title: a.title,
      body: a.body,
      isActive: a.isActive,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    });
  }

  // PATCH
  const parsed = PatchBody.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  try {
    await AgreementAdminService.update(id, parsed.data);
    return ApiResponse.ok(res, { updated: true });
  } catch (err) {
    const code = (err as Error).message;
    if (code === "NOT_FOUND") return ApiResponse.notFound(res);
    if (code === "CANNOT_EDIT_ACTIVE") {
      return ApiResponse.error(res, code, "Versi aktif tidak dapat diedit", 409);
    }
    if (code === "VERSION_TAKEN") {
      return ApiResponse.error(res, code, "Versi sudah ada", 409);
    }
    return ApiResponse.error(res, code, code, 400);
  }
}

export default withMethod(["GET", "PATCH"], AuthGuards.withPermission("system.manage", handler));
