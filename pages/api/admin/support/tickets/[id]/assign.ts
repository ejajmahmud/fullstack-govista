import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { SupportTicketService } from "@/lib/services/SupportTicketService";

const Body = z.object({ staffId: z.string().min(1) });

export default withMethod(
  "POST",
  AuthGuards.withPermission("tickets.handle", async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    try {
      await SupportTicketService.assign(
        { id: session.user.id, email: session.user.email ?? "" },
        id,
        parsed.data.staffId
      );
      ApiResponse.ok(res, { assignedTo: parsed.data.staffId });
    } catch (err) {
      const code = (err as Error).message;
      const map: Record<string, [number, string]> = {
        TICKET_NOT_FOUND: [404, "Tiket tidak ditemukan"],
        STAFF_NOT_FOUND: [404, "Staff tidak ditemukan"],
      };
      const [status, message] = map[code] ?? [500, "Gagal menugaskan tiket"];
      ApiResponse.error(res, code, message, status);
    }
  })
);
