import { z } from "zod";
import type { NextApiRequest, NextApiResponse } from "next";
import type { Session } from "next-auth";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { AuditLog } from "@/lib/db/models";
import { SupportKnowledgeService } from "@/lib/services/SupportKnowledgeService";

const PatchBody = z.object({
  title: z.string().min(1).max(200),
  content: z.string().min(1).max(5000),
  category: z.string().max(60).optional(),
  isActive: z.boolean().optional(),
});

async function handler(req: NextApiRequest, res: NextApiResponse, session: Session) {
  await Db.connect();
  const id = typeof req.query.id === "string" ? req.query.id : "";
  if (!id) return ApiResponse.error(res, "BAD_REQUEST", "Missing id", 400);

  if (req.method === "PATCH") {
    const parsed = PatchBody.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    const item = await SupportKnowledgeService.upsert({ id: session.user.id }, { id, ...parsed.data });
    await AuditLog.create({
      actorId: session.user.id,
      actorEmail: session.user.email ?? "",
      action: "support.knowledge_edit",
      metadata: { knowledgeId: id, op: "update" },
    });
    return ApiResponse.ok(res, { item });
  }

  await SupportKnowledgeService.remove(id);
  await AuditLog.create({
    actorId: session.user.id,
    actorEmail: session.user.email ?? "",
    action: "support.knowledge_edit",
    metadata: { knowledgeId: id, op: "delete" },
  });
  ApiResponse.ok(res, { deleted: true });
}

export default withMethod(["PATCH", "DELETE"], AuthGuards.withPermission("tickets.handle", handler));
