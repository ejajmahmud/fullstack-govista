import type { NextApiRequest, NextApiResponse } from "next";
import type { Session } from "next-auth";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { CannedReplyService } from "@/lib/services/CannedReplyService";

const CreateBody = z.object({
  title: z.string().min(2).max(120),
  body: z.string().min(1).max(4000),
});

async function handler(req: NextApiRequest, res: NextApiResponse, session: Session) {
  await Db.connect();
  if (req.method === "GET") {
    const items = await CannedReplyService.list();
    return ApiResponse.ok(res, { items });
  }
  const parsed = CreateBody.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
  const created = await CannedReplyService.create(session.user.id, parsed.data);
  return ApiResponse.ok(res, created, 201);
}

export default withMethod(["GET", "POST"], AuthGuards.withPermission("tickets.handle", handler));
