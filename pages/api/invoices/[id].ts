import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Invoice } from "@/lib/db/models";

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    await Db.connect();
    const filter: Record<string, unknown> = { _id: id };
    if (session.user.role !== "super_admin") filter.userId = session.user.id;
    const inv = await Invoice.findOne(filter).lean();
    if (!inv) return ApiResponse.notFound(res);

    ApiResponse.ok(res, {
      id: String(inv._id),
      invoiceNo: inv.invoiceNo,
      periodStart: inv.periodStart,
      periodEnd: inv.periodEnd,
      lineItems: inv.lineItems,
      subtotal: inv.subtotal,
      taxes: inv.taxes,
      total: inv.total,
      status: inv.status,
      sentAt: inv.sentAt ?? null,
      paidAt: inv.paidAt ?? null,
      dueDate: inv.dueDate ?? null,
      paymentUrl: inv.flip?.paymentUrl ?? null,
      pdfFileKey: inv.pdfFileKey ?? null,
    });
  })
);
