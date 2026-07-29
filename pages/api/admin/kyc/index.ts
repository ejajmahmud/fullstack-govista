import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { User } from "@/lib/db/models";

const Query = z.object({
  status: z
    .enum(["pending_kyc_review", "active", "kyc_rejected", "all"])
    .default("pending_kyc_review"),
  q: z.string().optional(),
});

export default withMethod(
  "GET",
  AuthGuards.withPermission("kyc.review", async (req, res) => {
    const parsed = Query.safeParse({
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      q: typeof req.query.q === "string" ? req.query.q : undefined,
    });
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    const filter: Record<string, unknown> = { role: "user" };
    if (parsed.data.status !== "all") {
      filter.status = parsed.data.status;
    } else {
      filter.status = { $in: ["pending_kyc_review", "active", "kyc_rejected"] };
    }
    if (parsed.data.q) {
      const re = new RegExp(parsed.data.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ email: re }, { fullName: re }];
    }

    const users = await User.find(filter)
      .select("email fullName phone status kycSubmittedAt kycReviewedAt riskCategory")
      .sort({ kycSubmittedAt: 1 })
      .limit(100)
      .lean();

    ApiResponse.ok(res, {
      items: users.map((u) => ({
        id: String(u._id),
        email: u.email,
        fullName: u.fullName,
        phone: u.phone,
        status: u.status,
        kycSubmittedAt: u.kycSubmittedAt ?? null,
        kycReviewedAt: u.kycReviewedAt ?? null,
        riskCategory: u.riskCategory ?? null,
      })),
    });
  })
);
