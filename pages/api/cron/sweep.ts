import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { env } from "@/lib/env";
import { PurchaseService } from "@/lib/services/PurchaseService";
import { SubscriptionService } from "@/lib/services/SubscriptionService";
import { CommissionService } from "@/lib/services/CommissionService";

/**
 * Cron-friendly sweep endpoint. Authenticated by `x-cron-secret` header
 * matching env.CRON_SECRET (when configured) — or via Vercel Cron's
 * built-in `Authorization: Bearer <CRON_SECRET>` header pattern.
 *
 * Skips auth if CRON_SECRET is empty (dev convenience).
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST" && req.method !== "GET") {
    res.setHeader("Allow", "POST, GET");
    return ApiResponse.methodNotAllowed(res, ["POST", "GET"]);
  }

  const expected = env.CRON_SECRET;
  if (expected) {
    const fromHeader = (req.headers["x-cron-secret"] as string | undefined) ?? "";
    const fromAuth = ((req.headers.authorization as string | undefined) ?? "").replace(
      /^Bearer\s+/i,
      ""
    );
    if (fromHeader !== expected && fromAuth !== expected) {
      return ApiResponse.unauthorized(res, "Invalid cron secret");
    }
  }

  await Db.connect();
  const [purchasesExpired, subscriptionsExpired] = await Promise.all([
    PurchaseService.sweepExpired(),
    SubscriptionService.sweepExpired(),
  ]);
  const reminders = await SubscriptionService.sweepExpiringReminders();
  const commission = await CommissionService.reconcile();
  ApiResponse.ok(res, {
    purchasesExpired,
    subscriptionsExpired,
    remindersSent: reminders.sent,
    commissionsCreated: commission.created,
    ranAt: new Date(),
  });
}
