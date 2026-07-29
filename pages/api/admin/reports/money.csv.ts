import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { ReportsService } from "@/lib/services/ReportsService";
import { parseRange, rangeForFilename } from "@/lib/services/reportRange";
import { Csv } from "@/lib/csv";

export default withMethod(
  "GET",
  AuthGuards.withPermission("reports.financial", async (req, res) => {
    const from = typeof req.query.from === "string" ? req.query.from : undefined;
    const to = typeof req.query.to === "string" ? req.query.to : undefined;

    let range;
    try {
      range = parseRange({ from, to });
    } catch (err) {
      return ApiResponse.error(res, "INVALID_RANGE", (err as Error).message, 400);
    }

    await Db.connect();
    const result = await ReportsService.moneyReport(range.from, range.to);

    const csv = new Csv([
      "Purchase No",
      "Created At",
      "Paid At",
      "User Email",
      "User Full Name",
      "Package",
      "Type",
      "Amount (IDR)",
      "Status",
    ]);
    for (const item of result.items) {
      csv.add([
        item.purchaseNo,
        item.createdAt,
        item.paidAt,
        item.userEmail,
        item.userFullName,
        item.packageName,
        item.packageType,
        item.amount,
        item.status,
      ]);
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="govista-money-report-${rangeForFilename(range)}.csv"`
    );
    res.send(csv.toString());
  })
);
