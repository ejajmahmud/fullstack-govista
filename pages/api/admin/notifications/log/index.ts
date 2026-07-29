import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { NotificationLog, User, NOTIF_CHANNELS, NOTIF_STATUSES } from "@/lib/db/models";

const Query = z.object({
  status: z.enum(NOTIF_STATUSES).or(z.literal("all")).optional(),
  channel: z.enum(NOTIF_CHANNELS).or(z.literal("all")).optional(),
  q: z.string().trim().min(1).max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(10).max(100).default(50),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const parsed = Query.safeParse(req.query);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
  const { status, channel, q, page, limit } = parsed.data;

  await Db.connect();

  const filter: Record<string, unknown> = {};
  if (status && status !== "all") filter.status = status;
  if (channel && channel !== "all") filter.channel = channel;
  if (q) {
    const re = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { to: { $regex: re, $options: "i" } },
      { topic: { $regex: re, $options: "i" } },
      { subject: { $regex: re, $options: "i" } },
      { error: { $regex: re, $options: "i" } },
    ];
  }

  const [total, rows] = await Promise.all([
    NotificationLog.countDocuments(filter),
    NotificationLog.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
  ]);

  const userIds = Array.from(new Set(rows.map((r) => String(r.userId)).filter(Boolean)));
  const users = await User.find({ _id: { $in: userIds } })
    .select("fullName email")
    .lean();
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  ApiResponse.ok(res, {
    items: rows.map((r) => ({
      id: String(r._id),
      channel: r.channel,
      topic: r.topic,
      to: r.to,
      subject: r.subject ?? null,
      status: r.status,
      providerRef: r.providerRef ?? null,
      error: r.error ?? null,
      bodyPreview: r.body.slice(0, 320),
      hasBody: !!r.body,
      sentAt: r.sentAt ?? null,
      createdAt: r.createdAt,
      user: r.userId
        ? (() => {
            const u = userMap.get(String(r.userId));
            return u ? { id: String(u._id), fullName: u.fullName, email: u.email } : null;
          })()
        : null,
    })),
    page,
    limit,
    total,
    hasMore: page * limit < total,
  });
}

export default withMethod("GET", AuthGuards.withPermission("system.manage", handler));
