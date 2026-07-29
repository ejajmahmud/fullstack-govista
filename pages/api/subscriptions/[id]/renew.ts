import type { NextApiRequest, NextApiResponse } from "next";
import { Types } from "mongoose";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Subscription } from "@/lib/db/models";
import { PurchaseService } from "@/lib/services/PurchaseService";

const RENEW_WINDOW_DAYS = 7;
const DAY_MS = 86_400_000;

export default withMethod(
  "POST",
  AuthGuards.withAuth(async (req: NextApiRequest, res: NextApiResponse, session) => {
    const id = req.query.id;
    if (typeof id !== "string" || !Types.ObjectId.isValid(id)) {
      return ApiResponse.error(res, "INVALID_PARAM", "id tidak valid", 400);
    }
    if (session.user.role !== "user") {
      return ApiResponse.forbidden(res, "Hanya user yang dapat memperpanjang");
    }

    await Db.connect();

    const sub = await Subscription.findById(id).select("userId packageId status endDate");
    if (!sub || String(sub.userId) !== session.user.id) return ApiResponse.notFound(res);
    if (sub.status === "cancelled") {
      return ApiResponse.error(res, "SUBSCRIPTION_CANCELLED", "Langganan sudah dibatalkan", 409);
    }

    const remainingMs = sub.endDate.getTime() - Date.now();
    const withinWindow = sub.status === "expired" || remainingMs <= RENEW_WINDOW_DAYS * DAY_MS;
    if (!withinWindow) {
      const daysUntilOpen = Math.ceil(remainingMs / DAY_MS) - RENEW_WINDOW_DAYS;
      return ApiResponse.error(
        res,
        "RENEW_TOO_EARLY",
        `Perpanjangan dibuka ${RENEW_WINDOW_DAYS} hari sebelum berakhir (${daysUntilOpen} hari lagi).`,
        409
      );
    }

    try {
      const result = await PurchaseService.create(session.user.id, String(sub.packageId), undefined, id);
      return ApiResponse.ok(res, { nextUrl: result.nextUrl, purchaseId: result.purchaseId }, 201);
    } catch (err) {
      const code = (err as Error).message;
      const map: Record<string, [number, string]> = {
        USER_NOT_FOUND: [404, "User tidak ditemukan"],
        STATUS_NOT_ACTIVE: [403, "Akun belum aktif"],
        PACKAGE_NOT_AVAILABLE: [409, "Paket tidak tersedia lagi"],
        SUBSCRIPTION_NOT_FOUND: [404, "Langganan tidak ditemukan"],
        RENEW_PACKAGE_MISMATCH: [409, "Paket tidak cocok dengan langganan"],
        SUBSCRIPTION_CANCELLED: [409, "Langganan sudah dibatalkan"],
      };
      const [status, message] = map[code] ?? [500, "Gagal memperpanjang"];
      return ApiResponse.error(res, code, message, status);
    }
  })
);
