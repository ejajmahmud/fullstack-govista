import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { ReportsService } from "@/lib/services/ReportsService";
import { parseRange } from "@/lib/services/reportRange";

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
    ApiResponse.ok(res, { rows: result.rows, totals: result.totals });
  })
);
