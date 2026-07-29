import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { ProductService } from "@/lib/services/ProductService";
import { PACKAGE_TYPES } from "@/lib/db/models";

const ObjectIdLike = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid ObjectId");

const PatchBody = z.object({
  name: z.string().min(2).max(120).optional(),
  type: z.enum(PACKAGE_TYPES).optional(),
  description: z.string().min(10).max(10_000).optional(),
  price: z.coerce.number().int().min(0).optional(),
  durationDays: z.coerce.number().int().min(1).optional(),
  performanceFeePct: z.coerce.number().min(0).max(100).optional(),
  headCoordinatorCommissionPct: z.coerce.number().min(0).max(100).optional(),
  developerCommissionPct: z.coerce.number().min(0).max(100).optional(),
  features: z.array(z.string().min(1).max(200)).optional(),
  isActive: z.boolean().optional(),
  responsiblePersonId: ObjectIdLike.optional(),
  nomenclature: z.string().min(1).max(64).optional(),
});

async function handler(
  req: import("next").NextApiRequest,
  res: import("next").NextApiResponse
) {
  const id = req.query.id;
  if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);

  await Db.connect();

  if (req.method === "GET") {
    const item = await ProductService.getById(id);
    if (!item) return ApiResponse.notFound(res);
    return ApiResponse.ok(res, {
      id: String(item._id),
      name: item.name,
      type: item.type,
      description: item.description,
      imageKey: item.imageKey ?? null,
      price: item.price,
      currency: item.currency,
      durationDays: item.durationDays,
      performanceFeePct: item.performanceFeePct ?? null,
      headCoordinatorCommissionPct: item.headCoordinatorCommissionPct ?? null,
      developerCommissionPct: item.developerCommissionPct ?? null,
      features: item.features,
      isActive: item.isActive,
      responsiblePersonId: item.responsiblePersonId ? String(item.responsiblePersonId) : null,
      nomenclature: item.nomenclature ?? "000",
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  }

  if (req.method === "PATCH") {
    const parsed = PatchBody.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    try {
      await ProductService.update(id, parsed.data);
      return ApiResponse.ok(res, { updated: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "NOT_FOUND") return ApiResponse.notFound(res);
      return ApiResponse.error(res, code, code, 400);
    }
  }

  // DELETE = soft archive (isActive=false). Hard delete is not supported.
  try {
    await ProductService.setActive(id, false);
    return ApiResponse.ok(res, { archived: true });
  } catch (err) {
    if ((err as Error).message === "NOT_FOUND") return ApiResponse.notFound(res);
    throw err;
  }
}

export default withMethod(["GET", "PATCH", "DELETE"], AuthGuards.withPermission("packages.manage", handler));
