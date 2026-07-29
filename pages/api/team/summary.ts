import type { NextApiRequest, NextApiResponse } from "next";
import type { Session } from "next-auth";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { ReferralService } from "@/lib/services/ReferralService";

async function handler(_req: NextApiRequest, res: NextApiResponse, session: Session) {
  await Db.connect();
  const referralCode = await ReferralService.ensureCode(session.user.id);
  ApiResponse.ok(res, { referralCode });
}

export default withMethod("GET", AuthGuards.withPermission("team.read", handler));
