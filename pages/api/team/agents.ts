import type { NextApiRequest, NextApiResponse } from "next";
import type { Session } from "next-auth";
import { Types } from "mongoose";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { User, Purchase } from "@/lib/db/models";

async function handler(_req: NextApiRequest, res: NextApiResponse, session: Session) {
  await Db.connect();
  const agents = await User.find({ role: "agent", headCoordinatorId: session.user.id })
    .select("fullName email referralCode createdAt")
    .sort({ createdAt: -1 })
    .lean();
  const agentIds = agents.map((a) => a._id as Types.ObjectId);

  const clientCounts = await User.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $match: { referredBy: { $in: agentIds } } },
    { $group: { _id: "$referredBy", count: { $sum: 1 } } },
  ]);
  const salesByAgent = await Purchase.aggregate<{ _id: Types.ObjectId; count: number; gross: number }>([
    { $match: { status: "paid", "attribution.agentId": { $in: agentIds } } },
    { $group: { _id: "$attribution.agentId", count: { $sum: 1 }, gross: { $sum: "$amount" } } },
  ]);
  const cc = new Map(clientCounts.map((r) => [String(r._id), r.count]));
  const sc = new Map(salesByAgent.map((r) => [String(r._id), r]));

  ApiResponse.ok(res, {
    items: agents.map((a) => ({
      id: String(a._id),
      fullName: a.fullName,
      email: a.email,
      referralCode: a.referralCode ?? null,
      clientCount: cc.get(String(a._id)) ?? 0,
      salesCount: sc.get(String(a._id))?.count ?? 0,
      salesGross: sc.get(String(a._id))?.gross ?? 0,
    })),
  });
}

export default withMethod("GET", AuthGuards.withPermission("team.read", handler));
