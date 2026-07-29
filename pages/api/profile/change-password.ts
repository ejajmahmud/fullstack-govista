import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { UserProfileService } from "@/lib/services/UserProfileService";

const Body = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8).max(128),
    newPasswordConfirm: z.string().min(8).max(128),
  })
  .refine((v) => v.newPassword === v.newPasswordConfirm, {
    message: "Konfirmasi password tidak cocok",
    path: ["newPasswordConfirm"],
  });

export default withMethod(
  "POST",
  AuthGuards.withAuth(async (req, res, session) => {
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    try {
      await UserProfileService.changePassword(
        session.user.id,
        parsed.data.currentPassword,
        parsed.data.newPassword
      );
      ApiResponse.ok(res, { changed: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "CURRENT_PASSWORD_WRONG") {
        return ApiResponse.error(res, code, "Password saat ini salah", 400);
      }
      if (code === "NEW_PASSWORD_TOO_SHORT") {
        return ApiResponse.error(res, code, "Password baru minimal 8 karakter", 400);
      }
      if (code === "NEW_PASSWORD_WEAK") {
        return ApiResponse.error(res, code, "Password harus mengandung huruf dan angka", 400);
      }
      if (code === "NEW_PASSWORD_SAME_AS_OLD") {
        return ApiResponse.error(res, code, "Password baru tidak boleh sama dengan yang lama", 400);
      }
      throw err;
    }
  })
);
