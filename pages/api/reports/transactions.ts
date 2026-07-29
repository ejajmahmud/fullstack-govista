import type { NextApiRequest, NextApiResponse } from "next";
import type { Session } from "next-auth";
import { Types } from "mongoose";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Purchase } from "@/lib/db/models";

// Role-scoped transaction report.
// super_admin → all paid purchases; head_coordinator → their downline
// (attribution.headCoordinatorId); agent → their own clients (attribution.agentId).
async function handler(req: NextApiRequest, res: NextApiResponse, session: Session) {
  await Db.connect();

  const role = session.user.role;
  const match: Record<string, unknown> = { status: "paid" };
  if (role === "head_coordinator") {
    match["attribution.headCoordinatorId"] = new Types.ObjectId(session.user.id);
  } else if (role === "agent") {
    match["attribution.agentId"] = new Types.ObjectId(session.user.id);
  } else if (role !== "super_admin") {
    return ApiResponse.forbidden(res);
  }

  const from = typeof req.query.from === "string" ? new Date(req.query.from) : null;
  const to = typeof req.query.to === "string" ? new Date(req.query.to) : null;
  if (from && to && !isNaN(from.getTime()) && !isNaN(to.getTime())) {
    match.paidAt = { $gte: from, $lte: to };
  }

  const [summaryAgg, rows] = await Promise.all([
    Purchase.aggregate<{ count: number; gross: number; ppn: number; discount: number; nett: number }>([
      { $match: match },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          gross: { $sum: "$amount" },
          ppn: { $sum: { $ifNull: ["$taxes.ppnAmount", 0] } },
          discount: { $sum: { $ifNull: ["$discountAmount", 0] } },
          nett: { $sum: { $ifNull: ["$taxes.nettAmount", "$amount"] } },
        },
      },
    ]),
    Purchase.find(match)
      .sort({ paidAt: -1 })
      .limit(500)
      .populate("userId", "fullName email")
      .populate("attribution.agentId", "fullName")
      .populate("attribution.headCoordinatorId", "fullName")
      .lean(),
  ]);

  const name = (v: unknown) => (v as { fullName?: string })?.fullName ?? null;

  ApiResponse.ok(res, {
    scope: role === "super_admin" ? "all" : role === "head_coordinator" ? "downline" : "own",
    summary: {
      count: summaryAgg[0]?.count ?? 0,
      gross: summaryAgg[0]?.gross ?? 0,
      ppn: summaryAgg[0]?.ppn ?? 0,
      discount: summaryAgg[0]?.discount ?? 0,
      nett: summaryAgg[0]?.nett ?? 0,
    },
    rows: rows.map((p) => {
      const original = p.originalAmount ?? p.packageSnapshot.price;
      return {
        id: String(p._id),
        purchaseNo: p.purchaseNo,
        paidAt: p.paidAt ?? p.createdAt,
        status: p.status,
        paymentMethod: p.paymentMethod,
        buyerName: name(p.userId) ?? "—",
        agentName: name(p.attribution?.agentId),
        coordinatorName: name(p.attribution?.headCoordinatorId),
        packageName: p.packageSnapshot.name,
        packageType: p.packageSnapshot.type,
        originalPrice: original,
        voucherCode: p.voucherCode ?? null,
        discountPct: p.discountPct ?? 0,
        discount: p.discountAmount ?? 0,
        gross: p.amount,
        ppnPct: p.taxes?.ppnPct ?? 0,
        ppn: p.taxes?.ppnAmount ?? 0,
        nett: p.taxes?.nettAmount ?? p.amount,
      };
    }),
  });
}

export default withMethod("GET", AuthGuards.withAuth(handler));
