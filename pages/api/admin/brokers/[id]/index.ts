import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { BrokerService } from "@/lib/services/BrokerService";

const PatchBody = z.object({
  name: z.string().min(2).max(80).optional(),
  code: z.string().min(3).max(32).optional(),
  description: z.string().max(2000).optional(),
  websiteUrl: z.string().url().optional(),
  ibSupportContact: z.string().max(120).optional(),
  isActive: z.boolean().optional(),
});

async function handler(
  req: import("next").NextApiRequest,
  res: import("next").NextApiResponse
) {
  const id = req.query.id;
  if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);

  await Db.connect();

  if (req.method === "GET") {
    const b = await BrokerService.getById(id);
    if (!b) return ApiResponse.notFound(res);
    const links = await BrokerService.listLinks(id);
    return ApiResponse.ok(res, {
      id: String(b._id),
      name: b.name,
      code: b.code,
      description: b.description ?? null,
      logoKey: b.logoKey ?? null,
      websiteUrl: b.websiteUrl ?? null,
      ibSupportContact: b.ibSupportContact ?? null,
      isActive: b.isActive,
      links: links.map((l) => ({
        id: String(l._id),
        label: l.label,
        ibCode: l.ibCode,
        redirectUrl: l.redirectUrl,
        isActive: l.isActive,
        packageId: l.packageId ? String((l.packageId as { _id: { toString(): string } })._id) : null,
        packageName:
          l.packageId && typeof l.packageId === "object" && "name" in (l.packageId as object)
            ? (l.packageId as { name: string }).name
            : null,
      })),
    });
  }

  if (req.method === "PATCH") {
    const parsed = PatchBody.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    try {
      await BrokerService.update(id, parsed.data);
      return ApiResponse.ok(res, { updated: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "NOT_FOUND") return ApiResponse.notFound(res);
      if (code === "CODE_TAKEN") return ApiResponse.error(res, code, code, 409);
      return ApiResponse.error(res, code, code, 400);
    }
  }

  // DELETE = soft archive
  try {
    await BrokerService.setActive(id, false);
    return ApiResponse.ok(res, { archived: true });
  } catch (err) {
    if ((err as Error).message === "NOT_FOUND") return ApiResponse.notFound(res);
    throw err;
  }
}

export default withMethod(["GET", "PATCH", "DELETE"], AuthGuards.withPermission("system.manage", handler));
