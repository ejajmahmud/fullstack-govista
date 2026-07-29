import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { NotificationLog, User } from "@/lib/db/models";

export default withMethod(
  "GET",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }
    await Db.connect();

    const log = await NotificationLog.findById(id).lean();
    if (!log) return ApiResponse.notFound(res);

    let user = null;
    if (log.userId) {
      const u = await User.findById(log.userId).select("fullName email phone").lean();
      if (u) {
        user = {
          id: String(u._id),
          fullName: u.fullName,
          email: u.email,
          phone: u.phone,
        };
      }
    }

    ApiResponse.ok(res, {
      id: String(log._id),
      channel: log.channel,
      topic: log.topic,
      to: log.to,
      subject: log.subject ?? null,
      status: log.status,
      providerRef: log.providerRef ?? null,
      error: log.error ?? null,
      body: log.body,
      sentAt: log.sentAt ?? null,
      createdAt: log.createdAt,
      user,
    });
  })
);
