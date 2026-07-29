import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { UserNotification } from "@/lib/db/models";

export default withMethod(
  "POST",
  AuthGuards.withAuth(async (req, res, session) => {
    await Db.connect();
    const r = await UserNotification.updateMany(
      { userId: session.user.id, readAt: { $exists: false } },
      { $set: { readAt: new Date() } }
    );
    ApiResponse.ok(res, { marked: r.modifiedCount });
  })
);
