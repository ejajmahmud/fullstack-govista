import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { SubscriptionService } from "@/lib/services/SubscriptionService";

export default withMethod(
  "POST",
  AuthGuards.withAuth(async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }
    if (session.user.role !== "user") {
      return ApiResponse.forbidden(res, "Hanya user yang dapat membatalkan langganan");
    }
    await Db.connect();

    try {
      const out = await SubscriptionService.cancelByUser(session.user.id, id);
      ApiResponse.ok(res, out);
    } catch (err) {
      const code = (err as Error).message;
      const map: Record<string, [number, string]> = {
        SUBSCRIPTION_NOT_FOUND: [404, "Langganan tidak ditemukan"],
        FORBIDDEN: [403, "Bukan langganan Anda"],
        NOT_ACTIVE: [409, "Langganan tidak dalam status aktif"],
      };
      const [status, message] = map[code] ?? [500, "Gagal membatalkan langganan"];
      return ApiResponse.error(res, code, message, status);
    }
  })
);
