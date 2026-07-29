import type { NextApiRequest, NextApiResponse } from "next";
import type { Session } from "next-auth";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Commission } from "@/lib/db/models";

async function handler(_req: NextApiRequest, res: NextApiResponse, session: Session) {
  await Db.connect();
  const rows = await Commission.find({
    beneficiaryType: "head_coordinator",
    beneficiaryUserId: session.user.id,
  })
    .sort({ createdAt: -1 })
    .limit(300)
    .lean();

  ApiResponse.ok(res, {
    items: rows.map((r) => ({
      id: String(r._id),
      packageName: r.packageSnapshot.name,
      pct: r.pct,
      amount: r.amount,
      status: r.status,
      createdAt: r.createdAt,
    })),
  });
}

export default withMethod("GET", AuthGuards.withPermission("commissions.read.own", handler));
