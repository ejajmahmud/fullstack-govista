import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { PasswordResetService } from "@/lib/services/PasswordResetService";

const Body = z.object({
  token: z.string().min(10),
  newPassword: z
    .string()
    .min(8)
    .regex(/[A-Za-z]/, "harus mengandung huruf")
    .regex(/\d/, "harus mengandung angka"),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const parsed = Body.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  await Db.connect();

  try {
    const out = await PasswordResetService.consume(parsed.data.token, parsed.data.newPassword);
    ApiResponse.ok(res, { userId: out.userId, redirect: "/login?reset=1" });
  } catch (err) {
    const code = (err as Error).message;
    const map: Record<string, [number, string]> = {
      INVALID_TOKEN: [404, "Link reset tidak valid"],
      TOKEN_ALREADY_USED: [409, "Link reset sudah digunakan"],
      TOKEN_EXPIRED: [410, "Link reset sudah kadaluarsa"],
      USER_NOT_FOUND: [404, "Pengguna tidak ditemukan"],
      USER_NOT_ELIGIBLE: [403, "Akun tidak memenuhi syarat untuk reset password"],
    };
    const [status, message] = map[code] ?? [500, "Reset password gagal"];
    return ApiResponse.error(res, code, message, status);
  }
}

export default withMethod("POST", handler);
