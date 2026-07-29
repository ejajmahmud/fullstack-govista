import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { PurchaseService } from "@/lib/services/PurchaseService";
import { SubscriptionService } from "@/lib/services/SubscriptionService";
import { CommissionService } from "@/lib/services/CommissionService";

export default withMethod(
  "POST",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    await Db.connect();
    const [purchasesExpired, subscriptionsExpired] = await Promise.all([
      PurchaseService.sweepExpired(),
      SubscriptionService.sweepExpired(),
    ]);
    const commission = await CommissionService.reconcile();
    ApiResponse.ok(res, {
      purchasesExpired,
      subscriptionsExpired,
      commissionsCreated: commission.created,
    });
  })
);
