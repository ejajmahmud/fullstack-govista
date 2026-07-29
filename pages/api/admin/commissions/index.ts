import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Commission } from "@/lib/db/models";

const Query = z.object({
  status: z.enum(["unpaid", "paid", "cancelled", "all"]).default("unpaid"),
  beneficiaryType: z.enum(["developer", "head_coordinator", "all"]).default("all"),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const parsed = Query.safeParse(req.query);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  await Db.connect();
  const filter: Record<string, unknown> = {};
  if (parsed.data.status === "unpaid") filter.status = { $in: ["pending", "approved"] };
  else if (parsed.data.status !== "all") filter.status = parsed.data.status;
  if (parsed.data.beneficiaryType !== "all") filter.beneficiaryType = parsed.data.beneficiaryType;

  const rows = await Commission.find(filter)
    .sort({ createdAt: -1 })
    .limit(200)
    .populate("beneficiaryUserId", "fullName email")
    .populate("buyerUserId", "fullName email")
    .lean();

  ApiResponse.ok(res, {
    items: rows.map((r) => ({
      id: String(r._id),
      beneficiaryType: r.beneficiaryType,
      beneficiaryName:
        r.beneficiaryType === "developer"
          ? "Developer"
          : (r.beneficiaryUserId as unknown as { fullName?: string })?.fullName ?? "—",
      buyerName: (r.buyerUserId as unknown as { fullName?: string })?.fullName ?? "—",
      packageName: r.packageSnapshot.name,
      pct: r.pct,
      baseAmount: r.baseAmount,
      amount: r.amount,
      status: r.status,
      createdAt: r.createdAt,
      paidAt: r.paidAt ?? null,
      paymentRef: r.paymentRef ?? null,
      paymentProofKey: r.paymentProofKey ?? null,
    })),
  });
}

export default withMethod("GET", AuthGuards.withPermission("commissions.manage", handler));
