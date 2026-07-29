import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { PurchaseService } from "@/lib/services/PurchaseService";

export default withMethod(
  "POST",
  AuthGuards.withPermission("purchases.review", async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }
    await Db.connect();

    try {
      const out = await PurchaseService.approveManual(
        { adminId: session.user.id, adminEmail: session.user.email ?? "" },
        id
      );
      ApiResponse.ok(res, out);
    } catch (err) {
      const code = (err as Error).message;
      const map: Record<string, [number, string]> = {
        PURCHASE_NOT_FOUND: [404, "Pembelian tidak ditemukan"],
        NOT_MANUAL_TRANSFER: [409, "Metode pembayaran bukan manual transfer"],
        NOT_AWAITING_REVIEW: [409, "Status pembelian bukan menunggu review"],
      };
      const [status, message] = map[code] ?? [500, "Approve gagal"];
      return ApiResponse.error(res, code, message, status);
    }
  })
);
