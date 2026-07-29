import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { ActivationService } from "@/lib/services/ActivationService";

const Body = z.object({ token: z.string().min(10) });

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const parsed = Body.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  await Db.connect();

  try {
    const out = await ActivationService.consume(parsed.data.token);
    ApiResponse.ok(res, { userId: out.userId, redirect: "/login?activated=1" });
  } catch (err) {
    const code = (err as Error).message;
    const map: Record<string, [number, string]> = {
      INVALID_TOKEN: [404, "Link aktivasi tidak valid"],
      TOKEN_ALREADY_USED: [409, "Link aktivasi sudah digunakan"],
      TOKEN_EXPIRED: [410, "Link aktivasi sudah kadaluarsa"],
      USER_NOT_FOUND: [404, "Pengguna tidak ditemukan"],
    };
    const [status, message] = map[code] ?? [500, "Aktivasi gagal"];
    return ApiResponse.error(res, code, message, status);
  }
}

export default withMethod("POST", handler);
