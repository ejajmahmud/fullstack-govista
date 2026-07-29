import { Db } from "@/lib/db/client";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { ApiResponse } from "@/lib/api/response";
import { initSse } from "@/lib/sse";
import { SupportTicketService } from "@/lib/services/SupportTicketService";

export const config = { api: { responseLimit: false } };

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res, session) => {
    const id = String(req.query.id ?? "");
    if (!id) {
      return ApiResponse.notFound(res);
    }

    await Db.connect();

    const viewer = { id: session.user.id, role: session.user.role };
    const thread = await SupportTicketService.getThreadForViewer(id, viewer);
    if (!thread) {
      return ApiResponse.notFound(res);
    }

    const sse = initSse(req, res);

    let cursor =
      thread.messages.length > 0
        ? thread.messages[thread.messages.length - 1].createdAt
        : new Date(0).toISOString();
    let closed = false;

    const poll = setInterval(async () => {
      if (closed) return;
      try {
        const rows = await SupportTicketService.messagesSince(id, cursor);
        for (const message of rows) {
          sse.send({ type: "message", message });
          cursor = message.createdAt;
        }
      } catch {
        return;
      }
    }, 2000);

    const beat = setInterval(() => {
      if (!closed) sse.comment("ping");
    }, 15000);

    return await new Promise<void>((resolve) => {
      const stop = () => {
        if (closed) return;
        closed = true;
        clearInterval(poll);
        clearInterval(beat);
        clearTimeout(hard);
        res.end();
        resolve();
      };
      const hard = setTimeout(stop, 600000);
      sse.onClose(stop);
    });
  })
);
