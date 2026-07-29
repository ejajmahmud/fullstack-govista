import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { PurchaseService } from "@/lib/services/PurchaseService";
import { PAYMENT_METHODS } from "@/lib/db/types";

const Body = z.object({ method: z.enum(PAYMENT_METHODS) });

export default withMethod(
  "POST",
  AuthGuards.withAuth(async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }
    if (session.user.role !== "user") {
      return ApiResponse.forbidden(res, "Hanya user yang dapat memilih metode");
    }
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    try {
      const out = await PurchaseService.setPaymentMethod(
        session.user.id,
        id,
        parsed.data.method
      );
      ApiResponse.ok(res, out);
    } catch (err) {
      const code = (err as Error).message;
      const map: Record<string, [number, string]> = {
        PURCHASE_NOT_FOUND: [404, "Pembelian tidak ditemukan"],
        FORBIDDEN: [403, "Bukan pembelian Anda"],
        INVALID_METHOD: [422, "Metode pembayaran tidak valid"],
        METHOD_LOCKED: [409, "Metode tidak dapat diubah pada tahap ini"],
      };
      const [status, message] = map[code] ?? [500, "Gagal mengubah metode"];
      return ApiResponse.error(res, code, message, status);
    }
  })
);
