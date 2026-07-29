import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { UserProfileService } from "@/lib/services/UserProfileService";
import { User } from "@/lib/db/models";

const PatchBody = z.object({
  phone: z.string().min(8).max(20).optional(),
  address: z
    .object({
      line1: z.string().min(3).max(200).optional(),
      line2: z.string().max(200).optional(),
      city: z.string().min(2).max(80).optional(),
      province: z.string().min(2).max(80).optional(),
      postalCode: z.string().min(3).max(10).optional(),
    })
    .optional(),
  occupation: z.string().min(2).max(80).optional(),
  employerName: z.string().max(120).optional(),
  incomeRange: z.string().min(1).max(50).optional(),
  npwp: z.string().max(20).optional(),
});

async function handler(
  req: import("next").NextApiRequest,
  res: import("next").NextApiResponse,
  session: import("next-auth").Session
) {
  await Db.connect();

  if (req.method === "GET") {
    const u = await User.findById(session.user.id).lean();
    if (!u) return ApiResponse.notFound(res);
    return ApiResponse.ok(res, {
      email: u.email,
      fullName: u.fullName,
      phone: u.phone,
      role: u.role,
      status: u.status,
      dateOfBirth: u.dateOfBirth ?? null,
      address: {
        line1: u.address?.line1 ?? "",
        line2: u.address?.line2 ?? "",
        city: u.address?.city ?? "",
        province: u.address?.province ?? "",
        postalCode: u.address?.postalCode ?? "",
      },
      occupation: u.occupation ?? "",
      employerName: u.employerName ?? "",
      incomeRange: u.incomeRange ?? "",
      npwp: u.npwp ?? "",
      riskCategory: u.riskCategory ?? null,
      riskScore: u.riskScore ?? null,
      lastLoginAt: u.lastLoginAt ?? null,
      createdAt: u.createdAt,
    });
  }

  // PATCH
  const parsed = PatchBody.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  try {
    await UserProfileService.update(session.user.id, parsed.data);
    ApiResponse.ok(res, { updated: true });
  } catch (err) {
    const code = (err as Error).message;
    if (code === "USER_NOT_FOUND") return ApiResponse.notFound(res);
    return ApiResponse.error(res, code, code, 400);
  }
}

export default withMethod(["GET", "PATCH"], AuthGuards.withAuth(handler));
