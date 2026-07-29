import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { ProductService } from "@/lib/services/ProductService";
import { PACKAGE_TYPES } from "@/lib/db/models";

const ListQuery = z.object({
  type: z.enum(PACKAGE_TYPES).optional(),
  status: z.enum(["active", "inactive", "all"]).default("all"),
  q: z.string().optional(),
});

const ObjectIdLike = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid ObjectId");

const CreateBody = z.object({
  name: z.string().min(2).max(120),
  type: z.enum(PACKAGE_TYPES),
  description: z.string().min(10).max(10_000),
  price: z.coerce.number().int().min(0),
  durationDays: z.coerce.number().int().min(1),
  performanceFeePct: z.coerce.number().min(0).max(100).optional(),
  headCoordinatorCommissionPct: z.coerce.number().min(0).max(100).optional(),
  developerCommissionPct: z.coerce.number().min(0).max(100).optional(),
  features: z.array(z.string().min(1).max(200)).default([]),
  isActive: z.boolean().default(true),
  responsiblePersonId: ObjectIdLike,
  nomenclature: z.string().min(1).max(64),
});

async function handler(
  req: import("next").NextApiRequest,
  res: import("next").NextApiResponse,
  session: import("next-auth").Session
) {
  await Db.connect();

  if (req.method === "GET") {
    const parsed = ListQuery.safeParse({
      type: typeof req.query.type === "string" ? req.query.type : undefined,
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      q: typeof req.query.q === "string" ? req.query.q : undefined,
    });
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    const items = await ProductService.list(parsed.data);
    const stats = await ProductService.getSubscriptionStats(items.map((p) => p._id));
    return ApiResponse.ok(res, {
      expiringSoonDays: ProductService.expiringSoonDays,
      items: items.map((p) => {
        const s = stats.get(String(p._id)) ?? {
          active: 0,
          expiringSoon: 0,
          expired: 0,
          cancelled: 0,
        };
        return {
          id: String(p._id),
          name: p.name,
          type: p.type,
          price: p.price,
          durationDays: p.durationDays,
          isActive: p.isActive,
          imageKey: p.imageKey ?? null,
          nomenclature: p.nomenclature ?? "000",
          responsiblePersonId: p.responsiblePersonId ? String(p.responsiblePersonId) : null,
          createdAt: p.createdAt,
          subscriptions: s,
        };
      }),
    });
  }

  // POST
  const parsed = CreateBody.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  try {
    const id = await ProductService.create(parsed.data, session.user.id);
    return ApiResponse.ok(res, { id }, 201);
  } catch (err) {
    return ApiResponse.error(res, (err as Error).message, (err as Error).message, 400);
  }
}

export default withMethod(["GET", "POST"], AuthGuards.withPermission("packages.manage", handler));
