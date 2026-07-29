import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { UserWpaService } from "@/lib/services/UserWpaService";

const CreateBody = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().optional().or(z.literal("").transform(() => undefined)),
  licenseNumber: z.string().min(1).max(64),
  address: z.string().max(500).optional().or(z.literal("").transform(() => undefined)),
});

async function handler(
  req: import("next").NextApiRequest,
  res: import("next").NextApiResponse
) {
  await Db.connect();

  if (req.method === "GET") {
    const items = await UserWpaService.list();
    return ApiResponse.ok(res, {
      items: items.map((w) => ({
        id: String(w._id),
        name: w.name,
        email: w.email ?? null,
        licenseNumber: w.licenseNumber ?? null,
        address: w.address ?? null,
        createdAt: w.createdAt,
      })),
    });
  }

  // POST
  const parsed = CreateBody.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  try {
    const id = await UserWpaService.create(parsed.data);
    return ApiResponse.ok(res, { id }, 201);
  } catch (err) {
    return ApiResponse.error(res, (err as Error).message, (err as Error).message, 400);
  }
}

export default withMethod(["GET", "POST"], AuthGuards.withPermission("system.manage", handler));
