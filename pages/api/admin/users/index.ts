import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { User, USER_STATUSES } from "@/lib/db/models";

const Query = z.object({
  status: z.enum([...USER_STATUSES, "all"] as [string, ...string[]]).default("all"),
  role: z
    .enum(["user", "agent", "head_coordinator", "customer_service", "super_admin", "all"])
    .default("user"),
  q: z.string().optional(),
});

export default withMethod(
  "GET",
  AuthGuards.withPermission("users.read.all", async (req, res) => {
    const parsed = Query.safeParse({
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      role: typeof req.query.role === "string" ? req.query.role : undefined,
      q: typeof req.query.q === "string" ? req.query.q : undefined,
    });
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    const filter: Record<string, unknown> = {};
    if (parsed.data.role !== "all") filter.role = parsed.data.role;
    if (parsed.data.status !== "all") filter.status = parsed.data.status;
    if (parsed.data.q) {
      const re = new RegExp(parsed.data.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ email: re }, { fullName: re }, { phone: re }];
    }

    const users = await User.find(filter)
      .select("email fullName phone role status riskCategory kycSubmittedAt lastLoginAt createdAt")
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    ApiResponse.ok(res, {
      items: users.map((u) => ({
        id: String(u._id),
        email: u.email,
        fullName: u.fullName,
        phone: u.phone,
        role: u.role,
        status: u.status,
        riskCategory: u.riskCategory ?? null,
        kycSubmittedAt: u.kycSubmittedAt ?? null,
        lastLoginAt: u.lastLoginAt ?? null,
        createdAt: u.createdAt,
      })),
    });
  })
);
