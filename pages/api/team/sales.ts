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
  const hcId = new Types.ObjectId(session.user.id);
  const agents = await User.find({ role: "agent", headCoordinatorId: session.user.id })
    .select("_id fullName")
    .lean();
  const agentName = new Map(agents.map((a) => [String(a._id), a.fullName]));

  const rows = await Purchase.aggregate<{ _id: Types.ObjectId | null; count: number; gross: number; nett: number }>([
    { $match: { status: "paid", "attribution.headCoordinatorId": hcId } },
    {
      $group: {
        _id: "$attribution.agentId",
        count: { $sum: 1 },
        gross: { $sum: "$amount" },
        nett: { $sum: { $ifNull: ["$taxes.nettAmount", "$amount"] } },
      },
    },
    { $sort: { gross: -1 } },
  ]);

  const mapped = rows.map((r) => ({
    agentId: r._id ? String(r._id) : null,
    agentName: r._id ? agentName.get(String(r._id)) ?? "—" : "Langsung (tanpa agent)",
    count: r.count,
    gross: r.gross,
    nett: r.nett,
  }));
  const totals = mapped.reduce(
    (t, r) => ({ count: t.count + r.count, gross: t.gross + r.gross, nett: t.nett + r.nett }),
    { count: 0, gross: 0, nett: 0 }
  );

  ApiResponse.ok(res, { rows: mapped, totals });
}

export default withMethod("GET", AuthGuards.withPermission("sales.read.own", handler));
