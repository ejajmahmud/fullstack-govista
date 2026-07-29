import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { SupportTicketService } from "@/lib/services/SupportTicketService";

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }
    await Db.connect();
    const thread = await SupportTicketService.getThreadForViewer(id, {
      id: session.user.id,
      role: session.user.role,
    });
    if (!thread) return ApiResponse.notFound(res);
    return ApiResponse.ok(res, thread);
  })
);
