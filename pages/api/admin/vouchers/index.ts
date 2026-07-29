import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { VoucherService } from "@/lib/services/VoucherService";

const ObjectIdLike = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid ObjectId");

const BaseBody = z.object({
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
  res: import("next").NextApiResponse,
  session: import("next-auth").Session
) {
  await Db.connect();

  if (req.method === "GET") {
    const items = await VoucherService.list();
    return ApiResponse.ok(res, { items });
  }

  const parsed = BaseBody.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  try {
    const id = await VoucherService.create(
      {
        code: parsed.data.code,
        discountPct: parsed.data.discountPct,
        appliesToAllPackages: parsed.data.appliesToAllPackages,
        packageIds: parsed.data.packageIds,
        validFrom: new Date(parsed.data.validFrom),
        validUntil: new Date(parsed.data.validUntil),
        isActive: parsed.data.isActive,
      },
      session.user.id
    );
    return ApiResponse.ok(res, { id }, 201);
  } catch (err) {
    const code = (err as Error).message;
    if (code === "E11000" || /duplicate/i.test(code)) {
      return ApiResponse.error(res, "CODE_TAKEN", "Kode voucher sudah dipakai", 409);
    }
    return ApiResponse.error(res, code, code, 400);
  }
}

export default withMethod(["GET", "POST"], AuthGuards.withPermission("system.manage", handler));
