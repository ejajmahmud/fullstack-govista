import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { VoucherService } from "@/lib/services/VoucherService";
import { ServicePackage } from "@/lib/db/models";

const Body = z.object({
  code: z.string().min(1).max(32),
  packageId: z.string().regex(/^[a-f0-9]{24}$/i, "Invalid ObjectId"),
});

export default withMethod(
  "POST",
  AuthGuards.withStatus(["active"], async (req, res) => {
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();
    const pkg = await ServicePackage.findOne({ _id: parsed.data.packageId, isActive: true })
      .select("price")
      .lean();
    if (!pkg) return ApiResponse.notFound(res, "Paket tidak ditemukan");

    const preview = await VoucherService.preview(parsed.data.code, parsed.data.packageId, pkg.price);
    if (!preview.ok) {
      const msg: Record<typeof preview.error, string> = {
        VOUCHER_NOT_FOUND: "Kode voucher tidak ditemukan",
        VOUCHER_INACTIVE: "Voucher tidak aktif",
        VOUCHER_NOT_YET_ACTIVE: "Voucher belum berlaku",
        VOUCHER_EXPIRED: "Voucher sudah kedaluwarsa",
        VOUCHER_NOT_APPLICABLE: "Voucher tidak berlaku untuk paket ini",
      };
      return ApiResponse.error(res, preview.error, msg[preview.error], 400);
    }

    return ApiResponse.ok(res, preview);
  })
);
