import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Invoice, User } from "@/lib/db/models";

export default withMethod(
  "GET",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    const id = req.query.id;
    if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    await Db.connect();
    const inv = await Invoice.findById(id).lean();
    if (!inv) return ApiResponse.notFound(res);
    const u = await User.findById(inv.userId).select("email fullName phone npwp address").lean();

    ApiResponse.ok(res, {
      id: String(inv._id),
      invoiceNo: inv.invoiceNo,
      user: u
        ? {
            id: String(u._id),
            email: u.email,
            fullName: u.fullName,
            phone: u.phone,
            npwp: u.npwp ?? null,
            address: u.address ?? null,
          }
        : null,
      periodStart: inv.periodStart,
      periodEnd: inv.periodEnd,
      lineItems: inv.lineItems,
      subtotal: inv.subtotal,
      taxes: inv.taxes,
      total: inv.total,
      status: inv.status,
      approvedAt: inv.approvedAt ?? null,
      sentAt: inv.sentAt ?? null,
      paidAt: inv.paidAt ?? null,
      dueDate: inv.dueDate ?? null,
      pdfFileKey: inv.pdfFileKey ?? null,
      flip: inv.flip ?? null,
      tradingAccountNumber: inv.tradingAccountNumber ?? null,
      createdAt: inv.createdAt,
    });
  })
);
