import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { PasswordResetService } from "@/lib/services/PasswordResetService";

const Body = z.object({ email: z.string().email() });

function clientIp(req: NextApiRequest): string | undefined {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.length > 0) return fwd.split(",")[0]!.trim();
  if (Array.isArray(fwd) && fwd[0]) return fwd[0].split(",")[0]!.trim();
  return req.socket?.remoteAddress ?? undefined;
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const parsed = Body.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  await Db.connect();

  // Always silent — never reveal whether the email is registered.
  await PasswordResetService.request(parsed.data.email, clientIp(req));
  ApiResponse.ok(res, { sent: true });
}

export default withMethod("POST", handler);
