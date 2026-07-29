import type { NextApiRequest, NextApiResponse } from "next";
import type { Session } from "next-auth";
import { Types } from "mongoose";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Purchase, User } from "@/lib/db/models";

const nettExpr = { $sum: { $ifNull: ["$taxes.nettAmount", "$amount"] } };

async function handler(_req: NextApiRequest, res: NextApiResponse, session: Session) {
  await Db.connect();
  const agentId = new Types.ObjectId(session.user.id);
  const match = { status: "paid", "attribution.agentId": agentId };

  const [totalsAgg, byMonthAgg, byPackageAgg, clientCount] = await Promise.all([
    Purchase.aggregate<{ count: number; gross: number; nett: number }>([
      { $match: match },
      { $group: { _id: null, count: { $sum: 1 }, gross: { $sum: "$amount" }, nett: nettExpr } },
    ]),
    Purchase.aggregate<{ _id: { y: number; m: number }; count: number; gross: number; nett: number }>([
      { $match: match },
      {
        $group: {
          _id: { y: { $year: "$paidAt" }, m: { $month: "$paidAt" } },
          count: { $sum: 1 },
          gross: { $sum: "$amount" },
          nett: nettExpr,
        },
      },
      { $sort: { "_id.y": -1, "_id.m": -1 } },
      { $limit: 12 },
    ]),
    Purchase.aggregate<{ _id: string; count: number; gross: number; nett: number }>([
      { $match: match },
      { $group: { _id: "$packageSnapshot.name", count: { $sum: 1 }, gross: { $sum: "$amount" }, nett: nettExpr } },
      { $sort: { gross: -1 } },
    ]),
    User.countDocuments({ role: "user", referredBy: session.user.id }),
  ]);

  ApiResponse.ok(res, {
    totals: {
      count: totalsAgg[0]?.count ?? 0,
      gross: totalsAgg[0]?.gross ?? 0,
      nett: totalsAgg[0]?.nett ?? 0,
    },
    clientCount,
    byMonth: byMonthAgg.map((r) => ({ year: r._id.y, month: r._id.m, count: r.count, gross: r.gross, nett: r.nett })),
    byPackage: byPackageAgg.map((r) => ({ name: r._id ?? "—", count: r.count, gross: r.gross, nett: r.nett })),
  });
}

export default withMethod("GET", AuthGuards.withPermission("sales.read.own", handler));
