import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { UserNotification } from "@/lib/db/models";

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res, session) => {
    await Db.connect();
    const count = await UserNotification.countDocuments({
      userId: session.user.id,
      readAt: { $exists: false },
    });
    ApiResponse.ok(res, { count });
  })
);
