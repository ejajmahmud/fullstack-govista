import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { env } from "@/lib/env";

/**
 * Admin convenience: force-sign all unsigned signers (proxy to sim sign API
 * with `?force=admin`). Useful for triage from /admin/simulators.
 */
export default withMethod(
  "POST",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    if (env.PRIVY_MODE !== "simulator") {
      return ApiResponse.notFound(res, "Simulator disabled");
    }
    const docId = req.query.docId;
    if (typeof docId !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "docId required", 400);
    }

    await Db.connect();

    // Loop back to sign API so single source of truth for sign logic
    const r = await fetch(`${env.NEXTAUTH_URL}/api/sim/privy/${docId}/sign?force=admin`, {
      method: "POST",
    });
    const j = await r.json();
    res.status(r.status).json(j);
  })
);
