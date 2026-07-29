import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { SupportTicketService } from "@/lib/services/SupportTicketService";
import { SystemConfigService } from "@/lib/services/SystemConfigService";
import { SupportTicket } from "@/lib/db/models";
import { SUPPORT_TICKET_STATUSES, SUPPORT_TICKET_CATEGORIES } from "@/lib/db/types";

const Query = z.object({
  status: z.enum([...SUPPORT_TICKET_STATUSES] as [string, ...string[]]).optional(),
  category: z.enum([...SUPPORT_TICKET_CATEGORIES] as [string, ...string[]]).optional(),
  assignedTo: z.string().optional(),
  q: z.string().optional(),
});

export default withMethod(
  "GET",
  AuthGuards.withPermission("tickets.handle", async (req, res) => {
    const parsed = Query.safeParse({
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      category: typeof req.query.category === "string" ? req.query.category : undefined,
      assignedTo: typeof req.query.assignedTo === "string" ? req.query.assignedTo : undefined,
      q: typeof req.query.q === "string" ? req.query.q : undefined,
    });
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    const rows = await SupportTicketService.listForStaff(parsed.data);
    const ids = rows.map((r) => r.id);
    const timing = await SupportTicket.find({ _id: { $in: ids } })
      .select("createdAt firstResponseAt resolvedAt lastMessageAt lastReadByStaffAt")
      .lean();
    const byId = new Map(timing.map((t) => [String(t._id), t]));

    const firstMin =
      Number(await SystemConfigService.get("support.sla_first_response_minutes")) || 120;
    const resolMin =
      Number(await SystemConfigService.get("support.sla_resolution_minutes")) || 1440;
    const now = new Date();

    const items = rows.map((r) => {
      const t = byId.get(r.id);
      const sla = t
        ? SupportTicketService.computeSla(
            { createdAt: t.createdAt, firstResponseAt: t.firstResponseAt, resolvedAt: t.resolvedAt },
            { firstMin, resolMin },
            now
          )
        : { firstResponseOverdue: false, resolutionOverdue: false };
      const unread = t
        ? !t.lastReadByStaffAt || new Date(t.lastMessageAt) > new Date(t.lastReadByStaffAt)
        : false;
      return {
        ...r,
        firstResponseOverdue: sla.firstResponseOverdue,
        resolutionOverdue: sla.resolutionOverdue,
        unread,
      };
    });

    ApiResponse.ok(res, { items });
  })
);
