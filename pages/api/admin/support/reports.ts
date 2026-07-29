import type { NextApiRequest, NextApiResponse } from "next";
import type { Session } from "next-auth";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { SupportReportsService } from "@/lib/services/SupportReportsService";

async function handler(_req: NextApiRequest, res: NextApiResponse, session: Session) {
  await Db.connect();
  // Super admin (management) sees everyone; CS sees only their own KPIs.
  const scope = session.user.role === "super_admin" ? undefined : session.user.id;
  const [report, cs] = await Promise.all([
    SupportReportsService.report(scope ? { assignedTo: scope } : undefined),
    SupportReportsService.csPerformance(scope),
  ]);
  return ApiResponse.ok(res, { ...report, cs });
}

export default withMethod("GET", AuthGuards.withPermission("tickets.handle", handler));
