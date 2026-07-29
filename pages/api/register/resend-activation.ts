import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { User } from "@/lib/db/models";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { ActivationService } from "@/lib/services/ActivationService";

const Body = z.object({ email: z.string().email() });

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const parsed = Body.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  await Db.connect();

  const user = await User.findOne({ email: parsed.data.email.toLowerCase() });
  // Always return success — do not leak whether email is registered.
  if (!user || user.status !== "pending_activation") {
    return ApiResponse.ok(res, { sent: true });
  }

  await ActivationService.resend(user._id);
  ApiResponse.ok(res, { sent: true });
}

export default withMethod("POST", handler);
