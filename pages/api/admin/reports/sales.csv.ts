import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { ReportsService } from "@/lib/services/ReportsService";
import { parseRange, rangeForFilename } from "@/lib/services/reportRange";
import { Csv } from "@/lib/csv";

export default withMethod(
  "GET",
  AuthGuards.withPermission("reports.sales", async (req, res) => {
    const from = typeof req.query.from === "string" ? req.query.from : undefined;
    const to = typeof req.query.to === "string" ? req.query.to : undefined;

    let range;
    try {
      range = parseRange({ from, to });
    } catch (err) {
      return ApiResponse.error(res, "INVALID_RANGE", (err as Error).message, 400);
    }

    await Db.connect();
    const result = await ReportsService.salesReport(range.from, range.to);

    const csv = new Csv(["Agent", "Koordinator", "Transaksi", "Gross (IDR)", "Nett (IDR)"]);
    for (const r of result.rows) {
      csv.add([r.agentName, r.coordinatorName ?? "-", r.count, r.gross, r.nett]);
    }
    csv.add(["TOTAL", "", result.totals.count, result.totals.gross, result.totals.nett]);

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="govista-sales-${rangeForFilename(range)}.csv"`
    );
    res.send(csv.toString());
  })
);
