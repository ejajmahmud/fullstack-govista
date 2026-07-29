import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { BrokerService } from "@/lib/services/BrokerService";

const CreateBody = z.object({
  name: z.string().min(2).max(80),
  code: z.string().min(3).max(32),
  description: z.string().max(2000).optional(),
  websiteUrl: z.string().url().optional(),
  ibSupportContact: z.string().max(120).optional(),
  isActive: z.boolean().default(true),
});

async function handler(
  req: import("next").NextApiRequest,
  res: import("next").NextApiResponse,
  session: import("next-auth").Session
) {
  await Db.connect();
  if (req.method === "GET") {
    const items = await BrokerService.list();
    return ApiResponse.ok(res, {
      items: items.map((b) => ({
        id: String(b._id),
        name: b.name,
        code: b.code,
        description: b.description ?? null,
        logoKey: b.logoKey ?? null,
        websiteUrl: b.websiteUrl ?? null,
        isActive: b.isActive,
        createdAt: b.createdAt,
      })),
    });
  }

  const parsed = CreateBody.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  try {
    const r = await BrokerService.create(parsed.data, session.user.id);
    return ApiResponse.ok(res, r, 201);
  } catch (err) {
    const code = (err as Error).message;
    if (code === "CODE_TAKEN") return ApiResponse.error(res, code, "Kode broker sudah dipakai", 409);
    return ApiResponse.error(res, code, code, 400);
  }
}

export default withMethod(["GET", "POST"], AuthGuards.withPermission("system.manage", handler));
