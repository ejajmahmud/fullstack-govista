import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { BrokerService } from "@/lib/services/BrokerService";

/**
 * Records a click and 302-redirects to the broker's IB URL.
 * Auth-required so we can attribute clicks to users.
 *
 * Query: ?linkId=<brokerLinkId>
 */
export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req: NextApiRequest, res: NextApiResponse, session) => {
    const linkId = req.query.linkId;
    if (typeof linkId !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "linkId required", 400);
    }

    if (session.user.role !== "super_admin") {
      const allowed = await BrokerService.userHasPaidPurchase(session.user.id);
      if (!allowed) return ApiResponse.forbidden(res, "Akses tersedia setelah pembelian pertama");
    }

    await Db.connect();

    const ip = (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0].trim()
      || req.socket.remoteAddress
      || undefined;

    try {
      const { redirectUrl } = await BrokerService.recordClickAndResolve(
        linkId,
        session.user.id,
        ip,
        req.headers["user-agent"],
        req.headers.referer
      );
      res.redirect(302, redirectUrl);
    } catch (err) {
      const code = (err as Error).message;
      if (code === "LINK_NOT_AVAILABLE" || code === "BROKER_NOT_AVAILABLE") {
        return ApiResponse.notFound(res, code);
      }
      throw err;
    }
  })
);
