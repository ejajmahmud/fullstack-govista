import type { NextApiRequest, NextApiResponse } from "next";
import type { Session } from "next-auth";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { User } from "@/lib/db/models";

async function handler(_req: NextApiRequest, res: NextApiResponse, session: Session) {
  await Db.connect();
  const clients = await User.find({ role: "user", referredBy: session.user.id })
    .select("fullName email status createdAt")
    .sort({ createdAt: -1 })
    .limit(1000)
    .lean();
  ApiResponse.ok(res, {
    items: clients.map((c) => ({
      id: String(c._id),
      fullName: c.fullName,
      email: c.email,
      status: c.status,
      createdAt: c.createdAt,
    })),
  });
}

export default withMethod("GET", AuthGuards.withPermission("sales.read.own", handler));
