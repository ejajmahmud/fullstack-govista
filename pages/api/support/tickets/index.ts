import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { SupportTicketService } from "@/lib/services/SupportTicketService";
import { SUPPORT_TICKET_CATEGORIES } from "@/lib/db/types";

const CreateBody = z.object({
  subject: z.string().min(3).max(160),
  category: z.enum(SUPPORT_TICKET_CATEGORIES),
  body: z.string().min(1).max(4000),
});

export default withMethod(
  ["GET", "POST"],
  AuthGuards.withAuth(async (req, res, session) => {
    if (session.user.role !== "user") {
      return ApiResponse.forbidden(res, "Hanya user reguler yang dapat membuka tiket");
    }
    await Db.connect();

    if (req.method === "GET") {
      const items = await SupportTicketService.listForClient(session.user.id);
      return ApiResponse.ok(res, { items });
    }

    const parsed = CreateBody.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    const result = await SupportTicketService.create(session.user.id, {
      subject: parsed.data.subject,
      category: parsed.data.category,
      body: parsed.data.body,
    });
    return ApiResponse.ok(res, result, 201);
  })
);
