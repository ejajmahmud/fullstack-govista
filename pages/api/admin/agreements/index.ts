import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { AgreementAdminService } from "@/lib/services/AgreementAdminService";

const CreateBody = z.object({
  version: z.string().min(1).max(20),
  title: z.string().min(3).max(200),
  body: z.string().min(50).max(100_000),
  purpose: z.enum(["registration"]).default("registration"),
  kind: z.enum(["tos", "privacy", "legacy"]).default("legacy"),
});

async function handler(
  req: import("next").NextApiRequest,
  res: import("next").NextApiResponse,
  session: import("next-auth").Session
) {
  await Db.connect();

  if (req.method === "GET") {
    const items = await AgreementAdminService.list();
    return ApiResponse.ok(res, { items });
  }

  // POST
  const parsed = CreateBody.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  try {
    const r = await AgreementAdminService.create(parsed.data, session.user.id);
    return ApiResponse.ok(res, r, 201);
  } catch (err) {
    const code = (err as Error).message;
    if (code === "VERSION_TAKEN") return ApiResponse.error(res, code, "Versi sudah ada", 409);
    return ApiResponse.error(res, code, code, 400);
  }
}

export default withMethod(["GET", "POST"], AuthGuards.withPermission("system.manage", handler));
