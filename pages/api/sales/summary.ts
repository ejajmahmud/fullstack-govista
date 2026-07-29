import type { NextApiRequest, NextApiResponse } from "next";
import type { Session } from "next-auth";
import { Types } from "mongoose";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { User, Purchase } from "@/lib/db/models";
import { ReferralService } from "@/lib/services/ReferralService";

async function handler(_req: NextApiRequest, res: NextApiResponse, session: Session) {
  await Db.connect();
  const code = await ReferralService.ensureCode(session.user.id);
  const clientCount = await User.countDocuments({ role: "user", referredBy: session.user.id });
  const agg = await Purchase.aggregate<{ count: number; gross: number; nett: number }>([
    { $match: { status: "paid", "attribution.agentId": new Types.ObjectId(session.user.id) } },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        gross: { $sum: "$amount" },
        nett: { $sum: { $ifNull: ["$taxes.nettAmount", "$amount"] } },
      },
    },
  ]);
  ApiResponse.ok(res, {
    referralCode: code,
    clientCount,
    salesCount: agg[0]?.count ?? 0,
    salesGross: agg[0]?.gross ?? 0,
    salesNett: agg[0]?.nett ?? 0,
  });
}

export default withMethod("GET", AuthGuards.withPermission("sales.read.own", handler));
