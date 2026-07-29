import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { InvoiceService } from "@/lib/services/InvoiceService";

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res, session) => {
    await Db.connect();
    const items = await InvoiceService.listForUser(session.user.id);
    ApiResponse.ok(res, {
      items: items.map((inv) => ({
        id: String(inv._id),
        invoiceNo: inv.invoiceNo,
        periodStart: inv.periodStart,
        periodEnd: inv.periodEnd,
        subtotal: inv.subtotal,
        total: inv.total,
        status: inv.status,
        sentAt: inv.sentAt ?? null,
        paidAt: inv.paidAt ?? null,
        dueDate: inv.dueDate ?? null,
        paymentUrl: inv.flip?.paymentUrl ?? null,
      })),
    });
  })
);
