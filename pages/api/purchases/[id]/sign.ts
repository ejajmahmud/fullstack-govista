import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { PurchaseService } from "@/lib/services/PurchaseService";

export default withMethod(
  "POST",
  AuthGuards.withAuth(async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }
    if (session.user.role !== "user") {
      return ApiResponse.forbidden(res, "Hanya user yang dapat menandatangani");
    }
    await Db.connect();

    try {
      const out = await PurchaseService.requestSigning(session.user.id, id);
      ApiResponse.ok(res, out);
    } catch (err) {
      const code = (err as Error).message;
      const map: Record<string, [number, string]> = {
        PURCHASE_NOT_FOUND: [404, "Pembelian tidak ditemukan"],
        FORBIDDEN: [403, "Bukan pembelian Anda"],
        USER_NOT_FOUND: [404, "Pengguna tidak ditemukan"],
        ALREADY_SIGNED: [409, "Perjanjian sudah ditandatangani"],
        PURCHASE_AGREEMENT_NOT_CONFIGURED: [
          409,
          "Admin belum mengaktifkan perjanjian untuk pembelian. Hubungi support.",
        ],
      };
      const [status, message] = map[code] ?? [500, "Gagal memulai tanda tangan"];
      return ApiResponse.error(res, code, message, status);
    }
  })
);
