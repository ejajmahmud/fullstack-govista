import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { UserNotification } from "@/lib/db/models";

export default withMethod(
  ["PATCH", "POST"],
  AuthGuards.withAuth(async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    await Db.connect();
    const r = await UserNotification.updateOne(
      { _id: id, userId: session.user.id, readAt: { $exists: false } },
      { $set: { readAt: new Date() } }
    );
    if (r.matchedCount === 0) {
      // Either not found, not owned by this user, or already read — all return ok (idempotent)
      return ApiResponse.ok(res, { read: false });
    }
    ApiResponse.ok(res, { read: true });
  })
);
