import type { NextApiRequest, NextApiResponse } from "next";
import type { Session } from "next-auth";
import type { Types } from "mongoose";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { User } from "@/lib/db/models";

async function handler(_req: NextApiRequest, res: NextApiResponse, session: Session) {
  await Db.connect();
  const agents = await User.find({ role: "agent", headCoordinatorId: session.user.id })
    .select("_id fullName")
    .lean();
  const agentName = new Map(agents.map((a) => [String(a._id), a.fullName]));
  const referrerIds = [...agents.map((a) => a._id as Types.ObjectId), session.user.id];

  const clients = await User.find({ role: "user", referredBy: { $in: referrerIds } })
    .select("fullName email status referredBy createdAt")
    .sort({ createdAt: -1 })
    .limit(1000)
    .lean();

  ApiResponse.ok(res, {
    items: clients.map((c) => {
      const refId = String(c.referredBy);
      const isDirect = refId === String(session.user.id);
      return {
        id: String(c._id),
        fullName: c.fullName,
        email: c.email,
        status: c.status,
        agentName: isDirect ? null : agentName.get(refId) ?? "—",
        direct: isDirect,
        createdAt: c.createdAt,
      };
    }),
  });
}

export default withMethod("GET", AuthGuards.withPermission("team.read", handler));
