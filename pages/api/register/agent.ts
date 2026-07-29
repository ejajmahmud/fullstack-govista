import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { RegistrationService } from "@/lib/services/RegistrationService";

const RegisterAgentBody = z.object({
  email: z.string().email(),
  password: z.string().min(8).regex(/[A-Za-z]/, "must contain a letter").regex(/\d/, "must contain a digit"),
  fullName: z.string().min(2).max(120),
  phone: z.string().min(8).max(20),
  agreementVersion: z.string().min(1),
  referralCode: z.string().min(4).max(16),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const parsed = RegisterAgentBody.safeParse(req.body);
  if (!parsed.success) {
    return ApiResponse.validationError(res, parsed.error.flatten());
  }

  await Db.connect();

  try {
    const { userId } = await RegistrationService.registerAgent(parsed.data);
    ApiResponse.ok(res, { userId, redirect: "/login?check_email=1" }, 201);
  } catch (err) {
    const code = (err as Error).message;
    if (code === "EMAIL_TAKEN") {
      return ApiResponse.error(res, "EMAIL_TAKEN", "Email sudah terdaftar", 409);
    }
    if (code === "AGREEMENT_VERSION_INVALID") {
      return ApiResponse.error(res, "AGREEMENT_VERSION_INVALID", "Versi agreement tidak valid", 400);
    }
    if (code === "REFERRAL_INVALID") {
      return ApiResponse.error(
        res,
        "REFERRAL_INVALID",
        "Kode referral koordinator tidak valid atau tidak aktif",
        400,
        { fieldErrors: { referralCode: ["Kode referral koordinator tidak valid atau tidak aktif"] } }
      );
    }
    throw err;
  }
}

export default withMethod("POST", handler);
