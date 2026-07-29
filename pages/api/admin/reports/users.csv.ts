import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { ReportsService, type UsersReportFilter } from "@/lib/services/ReportsService";
import { parseRange, rangeForFilename } from "@/lib/services/reportRange";
import { Csv } from "@/lib/csv";
import { USER_STATUSES } from "@/lib/db/types";

const Filter = z.object({
  status: z.enum(USER_STATUSES).optional(),
  riskCategory: z.enum(["conservative", "moderate", "aggressive"]).optional(),
});

export default withMethod(
  "GET",
  AuthGuards.withPermission("reports.financial", async (req, res) => {
    const from = typeof req.query.from === "string" ? req.query.from : undefined;
    const to = typeof req.query.to === "string" ? req.query.to : undefined;

    const parsedFilter = Filter.safeParse({
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      riskCategory: typeof req.query.riskCategory === "string" ? req.query.riskCategory : undefined,
    });
    if (!parsedFilter.success) return ApiResponse.validationError(res, parsedFilter.error.flatten());

    let range;
    try {
      range = parseRange({ from, to });
    } catch (err) {
      return ApiResponse.error(res, "INVALID_RANGE", (err as Error).message, 400);
    }

    await Db.connect();
    const result = await ReportsService.usersReport(
      range.from,
      range.to,
      parsedFilter.data as UsersReportFilter
    );

    const csv = new Csv([
      "Email",
      "Full Name",
      "Phone",
      "Status",
      "Role",
      "Risk Category",
      "Risk Score",
      "Registered At",
      "Last Login At",
      "KYC Submitted At",
      "KYC Reviewed At",
    ]);
    for (const u of result.items) {
      csv.add([
        u.email,
        u.fullName,
        u.phone,
        u.status,
        u.role,
        u.riskCategory ?? "",
        u.riskScore,
        u.registeredAt,
        u.lastLoginAt,
        u.kycSubmittedAt,
        u.kycReviewedAt,
      ]);
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="govista-users-report-${rangeForFilename(range)}.csv"`
    );
    res.send(csv.toString());
  })
);
