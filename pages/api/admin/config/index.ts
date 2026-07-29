import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { SystemConfig } from "@/lib/db/models";
import { SystemConfigService } from "@/lib/services/SystemConfigService";

const Body = z.object({
  key: z.string().min(1).max(100),
  value: z.unknown(),
  description: z.string().max(500).optional(),
});

async function handler(
  req: import("next").NextApiRequest,
  res: import("next").NextApiResponse,
  session: import("next-auth").Session
) {
  await Db.connect();

  if (req.method === "GET") {
    const items = await SystemConfig.find({}).sort({ key: 1 }).lean();
    return ApiResponse.ok(res, {
      items: items.map((c) => ({
        key: c.key,
        value: c.value,
        description: c.description ?? null,
        updatedAt: c.updatedAt,
      })),
    });
  }

  // POST/PUT (upsert)
  const parsed = Body.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  await SystemConfigService.set(
    parsed.data.key,
    parsed.data.value,
    session.user.id,
    parsed.data.description
  );
  ApiResponse.ok(res, { saved: true });
}

export default withMethod(["GET", "POST"], AuthGuards.withPermission("system.manage", handler));
