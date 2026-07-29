import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Purchase, User, type PurchaseStatus } from "@/lib/db/models";
import { PURCHASE_STATUSES, PAYMENT_METHODS } from "@/lib/db/types";

const Query = z.object({
  status: z.enum(PURCHASE_STATUSES).or(z.literal("all")).optional(),
  method: z.enum(PAYMENT_METHODS).or(z.literal("all")).optional(),
  q: z.string().trim().min(1).max(60).optional(),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const parsed = Query.safeParse(req.query);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  await Db.connect();

  const filter: Record<string, unknown> = {};
  if (parsed.data.status && parsed.data.status !== "all") {
    filter.status = parsed.data.status as PurchaseStatus;
  }
  if (parsed.data.method && parsed.data.method !== "all") {
    filter.paymentMethod = parsed.data.method;
  }
  if (parsed.data.q) {
    const q = parsed.data.q;
    // Search by purchaseNo OR user (email/name/phone) via separate user query.
    const userIds = await User.find({
      $or: [
        { email: { $regex: q, $options: "i" } },
        { fullName: { $regex: q, $options: "i" } },
        { phone: { $regex: q.replace(/\D/g, ""), $options: "i" } },
      ],
    })
      .select("_id")
      .limit(50)
      .lean();
    const ids = userIds.map((u) => u._id);
    if (ids.length > 0) {
      filter.$or = [{ purchaseNo: { $regex: q, $options: "i" } }, { userId: { $in: ids } }];
    } else {
      filter.purchaseNo = { $regex: q, $options: "i" };
    }
  }

  const items = await Purchase.find(filter)
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  const userIds = Array.from(new Set(items.map((p) => String(p.userId))));
  const users = await User.find({ _id: { $in: userIds } })
    .select("fullName email phone")
    .lean();
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  ApiResponse.ok(res, {
    items: items.map((p) => {
      const u = userMap.get(String(p.userId));
      return {
        id: String(p._id),
        purchaseNo: p.purchaseNo,
        packageName: p.packageSnapshot.name,
        amount: p.amount,
        status: p.status,
        paymentMethod: p.paymentMethod,
        proofUploadedAt: p.manualTransfer?.proofUploadedAt ?? null,
        createdAt: p.createdAt,
        paidAt: p.paidAt ?? null,
        user: u
          ? { id: String(u._id), fullName: u.fullName, email: u.email, phone: u.phone }
          : null,
      };
    }),
  });
}

export default withMethod("GET", AuthGuards.withPermission("purchases.review", handler));
