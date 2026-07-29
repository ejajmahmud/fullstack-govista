import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { NotificationService } from "@/lib/services/NotificationService";

export default withMethod(
  "POST",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }
    await Db.connect();

    try {
      const out = await NotificationService.retryFromLog(id);
      ApiResponse.ok(res, out);
    } catch (err) {
      const code = (err as Error).message;
      const map: Record<string, [number, string]> = {
        LOG_NOT_FOUND: [404, "Log notifikasi tidak ditemukan"],
        WA_NOT_CONFIGURED: [409, "Fonnte (WA) belum dikonfigurasi di server"],
      };
      const [status, message] = map[code] ?? [500, "Gagal retry notifikasi"];
      return ApiResponse.error(res, code, message, status);
    }
  })
);
