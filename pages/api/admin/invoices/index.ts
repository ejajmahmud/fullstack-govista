import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { InvoiceService } from "@/lib/services/InvoiceService";
import { Invoice, User, INVOICE_STATUSES } from "@/lib/db/models";

const Query = z.object({
  status: z.enum([...INVOICE_STATUSES, "all"] as [string, ...string[]]).default("all"),
  userId: z.string().optional(),
});

export default withMethod(
  "GET",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    const parsed = Query.safeParse({
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      userId: typeof req.query.userId === "string" ? req.query.userId : undefined,
    });
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();
    const items = await InvoiceService.listForAdmin({
      status: parsed.data.status === "all" ? undefined : (parsed.data.status as never),
      userId: parsed.data.userId,
    });
    const userIds = Array.from(new Set(items.map((i) => String(i.userId))));
    const users = await User.find({ _id: { $in: userIds } })
      .select("email fullName")
      .lean();
    const uMap = new Map(users.map((u) => [String(u._id), u]));

    ApiResponse.ok(res, {
      items: items.map((inv) => ({
        id: String(inv._id),
        invoiceNo: inv.invoiceNo,
        userId: String(inv.userId),
        userEmail: uMap.get(String(inv.userId))?.email ?? "(deleted)",
        userFullName: uMap.get(String(inv.userId))?.fullName ?? "(deleted)",
        periodStart: inv.periodStart,
        periodEnd: inv.periodEnd,
        subtotal: inv.subtotal,
        total: inv.total,
        status: inv.status,
        approvedAt: inv.approvedAt ?? null,
        sentAt: inv.sentAt ?? null,
        paidAt: inv.paidAt ?? null,
        dueDate: inv.dueDate ?? null,
        createdAt: inv.createdAt,
      })),
    });
    void Invoice; // silence unused
  })
);
