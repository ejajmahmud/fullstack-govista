import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { CannedReplyService } from "@/lib/services/CannedReplyService";

async function handler(req: NextApiRequest, res: NextApiResponse) {
  await Db.connect();
  const id = String(req.query.id ?? "");
  if (!id) return ApiResponse.validationError(res, { id: ["required"] });
  await CannedReplyService.remove(id);
  return ApiResponse.ok(res, { deleted: true });
}

export default withMethod("DELETE", AuthGuards.withPermission("tickets.handle", handler));
