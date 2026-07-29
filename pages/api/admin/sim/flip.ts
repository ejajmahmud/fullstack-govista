import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Purchase, SimFlipBill, User, SIM_BILL_STATUSES } from "@/lib/db/models";
import { env } from "@/lib/env";

const Query = z.object({
  status: z.enum([...SIM_BILL_STATUSES, "all"] as [string, ...string[]]).default("all"),
});

export default withMethod(
  "GET",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    if (env.FLIP_MODE !== "simulator") {
      return ApiResponse.notFound(res, "Simulator disabled in real mode");
    }

    const parsed = Query.safeParse({
      status: typeof req.query.status === "string" ? req.query.status : undefined,
    });
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    const filter: Record<string, unknown> = {};
    if (parsed.data.status !== "all") filter.status = parsed.data.status;

    const bills = await SimFlipBill.find(filter)
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    // Hydrate matching purchase + user (1 round-trip each)
    const externalIds = bills.map((b) => b.externalId);
    const purchases = await Purchase.find({ purchaseNo: { $in: externalIds } })
      .select("purchaseNo userId packageSnapshot status")
      .lean();
    const purchaseMap = new Map(purchases.map((p) => [p.purchaseNo, p]));

    const userIds = purchases.map((p) => p.userId);
    const users = await User.find({ _id: { $in: userIds } })
      .select("email fullName")
      .lean();
    const userMap = new Map(users.map((u) => [String(u._id), u]));

    ApiResponse.ok(res, {
      items: bills.map((b) => {
        const p = purchaseMap.get(b.externalId);
        const u = p ? userMap.get(String(p.userId)) : null;
        return {
          billId: b.billId,
          externalId: b.externalId,
          amount: b.amount,
          status: b.status,
          createdAt: b.createdAt,
          paidAt: b.paidAt ?? null,
          expiresAt: b.expiresAt,
          purchase: p
            ? {
                purchaseNo: p.purchaseNo,
                packageName: p.packageSnapshot.name,
                purchaseStatus: p.status,
              }
            : null,
          user: u ? { email: u.email, fullName: u.fullName } : null,
        };
      }),
    });
  })
);
