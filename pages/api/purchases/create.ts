import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { PurchaseService } from "@/lib/services/PurchaseService";

const Body = z.object({
  packageId: z.string().min(1),
  voucherCode: z.string().min(1).max(32).optional(),
});

export default withMethod(
  "POST",
  AuthGuards.withStatus(["active"], async (req, res, session) => {
    if (session.user.role !== "user") {
      return ApiResponse.forbidden(res, "Hanya user reguler yang dapat membeli");
    }

    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    try {
      const result = await PurchaseService.create(
        session.user.id,
        parsed.data.packageId,
        parsed.data.voucherCode
      );
      // Backwards-compatible: still expose `paymentUrl` when next step is `pay`,
      // but the canonical field is now `nextUrl` + `nextStep`.
      ApiResponse.ok(
        res,
        {
          ...result,
          paymentUrl: result.nextStep === "pay" ? result.nextUrl : null,
        },
        201
      );
    } catch (err) {
      const code = (err as Error).message;
      if (code === "USER_NOT_FOUND") return ApiResponse.notFound(res);
      if (code === "STATUS_NOT_ACTIVE") return ApiResponse.error(res, code, code, 409);
      if (code === "PACKAGE_NOT_AVAILABLE") return ApiResponse.error(res, code, code, 404);
      if (code === "ALREADY_SUBSCRIBED") {
        return ApiResponse.error(
          res,
          code,
          "Anda sudah berlangganan paket ini. Tidak perlu membeli ulang.",
          409
        );
      }
      if (code.startsWith("VOUCHER_")) {
        const msg: Record<string, string> = {
          VOUCHER_NOT_FOUND: "Kode voucher tidak ditemukan",
          VOUCHER_INACTIVE: "Voucher tidak aktif",
          VOUCHER_NOT_YET_ACTIVE: "Voucher belum berlaku",
          VOUCHER_EXPIRED: "Voucher sudah kedaluwarsa",
          VOUCHER_NOT_APPLICABLE: "Voucher tidak berlaku untuk paket ini",
        };
        return ApiResponse.error(res, code, msg[code] ?? code, 400);
      }
      throw err;
    }
  })
);
