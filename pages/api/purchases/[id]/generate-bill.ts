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
      return ApiResponse.forbidden(res, "Hanya user yang dapat generate VA/QRIS");
    }
    await Db.connect();

    try {
      const out = await PurchaseService.generateFlipBill(session.user.id, id);
      ApiResponse.ok(res, out);
    } catch (err) {
      const code = (err as Error).message;
      const map: Record<string, [number, string]> = {
        PURCHASE_NOT_FOUND: [404, "Pembelian tidak ditemukan"],
        FORBIDDEN: [403, "Bukan pembelian Anda"],
        NOT_FLIP_METHOD: [409, "Metode pembayaran bukan Flip"],
        NOT_SIGNED: [409, "Perjanjian belum ditandatangani"],
        PURCHASE_NOT_PENDING: [409, "Pembelian sudah tidak dalam tahap pembayaran"],
      };
      const [status, message] = map[code] ?? [500, "Gagal generate VA/QRIS"];
      return ApiResponse.error(res, code, message, status);
    }
  })
);
