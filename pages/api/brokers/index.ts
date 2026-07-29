import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { BrokerService } from "@/lib/services/BrokerService";

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res, session) => {
    await Db.connect();

    if (session.user.role === "super_admin") {
      // Admins always see brokers (no purchase gate)
      const items = await BrokerService.listActiveForUsers();
      return ApiResponse.ok(res, { items, gated: false });
    }

    const allowed = await BrokerService.userHasPaidPurchase(session.user.id);
    if (!allowed) {
      return ApiResponse.ok(res, { items: [], gated: true });
    }
    const items = await BrokerService.listActiveForUsers();
    ApiResponse.ok(res, { items, gated: false });
  })
);
