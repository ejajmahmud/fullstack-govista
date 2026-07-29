import { Db } from "@/lib/db/client";
import { User } from "@/lib/db/models";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";

/**
 * Mark the first-time activation tour as completed for the logged-in user.
 * Idempotent: only sets `tourCompletedAt` if not already set.
 */
export default withMethod(
  "POST",
  AuthGuards.withAuth(async (req, res, session) => {
    await Db.connect();
    await User.updateOne(
      { _id: session.user.id, tourCompletedAt: { $exists: false } },
      { $set: { tourCompletedAt: new Date() } }
    );
    ApiResponse.ok(res, { ok: true });
  })
);
