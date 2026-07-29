import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { UserNotification } from "@/lib/db/models";

const Query = z.object({
  filter: z.enum(["all", "unread"]).default("all"),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res, session) => {
    const parsed = Query.safeParse({
      filter: typeof req.query.filter === "string" ? req.query.filter : undefined,
      limit: typeof req.query.limit === "string" ? req.query.limit : undefined,
    });
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    const filter: Record<string, unknown> = { userId: session.user.id };
    if (parsed.data.filter === "unread") filter.readAt = { $exists: false };

    const items = await UserNotification.find(filter)
      .sort({ createdAt: -1 })
      .limit(parsed.data.limit)
      .lean();

    ApiResponse.ok(res, {
      items: items.map((n) => ({
        id: String(n._id),
        type: n.type,
        tone: n.tone,
        title: n.title,
        body: n.body,
        link: n.link ?? null,
        readAt: n.readAt ?? null,
        createdAt: n.createdAt,
      })),
    });
  })
);
