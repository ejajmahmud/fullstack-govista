import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { User } from "@/lib/db/models";

const Query = z.object({
  role: z.enum(["agent", "head_coordinator", "customer_service", "super_admin", "all"]).default("all"),
  q: z.string().optional(),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const parsed = Query.safeParse(req.query);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
  await Db.connect();

  const filter: Record<string, unknown> = {
    role: { $in: ["agent", "head_coordinator", "customer_service", "super_admin"] },
  };
  if (parsed.data.role !== "all") filter.role = parsed.data.role;
  if (parsed.data.q) {
    filter.$or = [
      { fullName: { $regex: parsed.data.q, $options: "i" } },
      { email: { $regex: parsed.data.q, $options: "i" } },
    ];
  }

  const rows = await User.find(filter)
    .select("fullName email role status headCoordinatorId referralCode createdAt")
    .sort({ createdAt: -1 })
    .limit(500)
    .populate("headCoordinatorId", "fullName")
    .lean();

  const coordinators = await User.find({ role: "head_coordinator", status: "active" })
    .select("fullName")
    .sort({ fullName: 1 })
    .lean();

  ApiResponse.ok(res, {
    items: rows.map((u) => ({
      id: String(u._id),
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      status: u.status,
      referralCode: u.referralCode ?? null,
      coordinatorName: (u.headCoordinatorId as unknown as { fullName?: string })?.fullName ?? null,
      createdAt: u.createdAt,
    })),
    coordinators: coordinators.map((c) => ({ id: String(c._id), fullName: c.fullName })),
  });
}

export default withMethod("GET", AuthGuards.withPermission("roles.manage", handler));
