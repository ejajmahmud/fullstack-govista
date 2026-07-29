import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { VoucherService } from "@/lib/services/VoucherService";

const ObjectIdLike = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid ObjectId");

const PatchBody = z.object({
  code: z.string().min(3).max(32),
  discountPct: z.coerce.number().int().min(1).max(100),
  appliesToAllPackages: z.boolean(),
  packageIds: z.array(ObjectIdLike).default([]),
  validFrom: z.string().datetime(),
  validUntil: z.string().datetime(),
  isActive: z.boolean(),
});

async function handler(
  req: import("next").NextApiRequest,
  res: import("next").NextApiResponse
) {
  const id = req.query.id;
  if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);

  await Db.connect();

  if (req.method === "GET") {
    const item = await VoucherService.getById(id);
    if (!item) return ApiResponse.notFound(res);
    return ApiResponse.ok(res, item);
  }

  if (req.method === "DELETE") {
    try {
      await VoucherService.setActive(id, false);
      return ApiResponse.ok(res, { archived: true });
    } catch (err) {
      if ((err as Error).message === "NOT_FOUND") return ApiResponse.notFound(res);
      throw err;
    }
  }

  // PATCH
  const parsed = PatchBody.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  try {
    await VoucherService.update(id, {
      code: parsed.data.code,
      discountPct: parsed.data.discountPct,
      appliesToAllPackages: parsed.data.appliesToAllPackages,
      packageIds: parsed.data.packageIds,
      validFrom: new Date(parsed.data.validFrom),
      validUntil: new Date(parsed.data.validUntil),
      isActive: parsed.data.isActive,
    });
    return ApiResponse.ok(res, { updated: true });
  } catch (err) {
    const code = (err as Error).message;
    if (code === "NOT_FOUND") return ApiResponse.notFound(res);
    if (/duplicate/i.test(code) || code === "E11000") {
      return ApiResponse.error(res, "CODE_TAKEN", "Kode voucher sudah dipakai", 409);
    }
    return ApiResponse.error(res, code, code, 400);
  }
}

export default withMethod(["GET", "PATCH", "DELETE"], AuthGuards.withPermission("system.manage", handler));
