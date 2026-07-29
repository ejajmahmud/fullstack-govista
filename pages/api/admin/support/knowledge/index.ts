import { z } from "zod";
import type { NextApiRequest, NextApiResponse } from "next";
import type { Session } from "next-auth";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { AuditLog } from "@/lib/db/models";
import { SupportKnowledgeService } from "@/lib/services/SupportKnowledgeService";

const CreateBody = z.object({
  title: z.string().min(1).max(200),
  content: z.string().min(1).max(5000),
  category: z.string().max(60).optional(),
  isActive: z.boolean().optional(),
});

async function handler(req: NextApiRequest, res: NextApiResponse, session: Session) {
  await Db.connect();

  if (req.method === "GET") {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (q) {
      const results = await SupportKnowledgeService.search(q, 5);
      return ApiResponse.ok(res, { results });
    }
    const items = await SupportKnowledgeService.list();
    return ApiResponse.ok(res, { items });
  }

  const parsed = CreateBody.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
  const item = await SupportKnowledgeService.upsert({ id: session.user.id }, parsed.data);
  await AuditLog.create({
    actorId: session.user.id,
    actorEmail: session.user.email ?? "",
    action: "support.knowledge_edit",
    metadata: { knowledgeId: item.id, op: "create" },
  });
  ApiResponse.ok(res, { item }, 201);
}

export default withMethod(["GET", "POST"], AuthGuards.withPermission("tickets.handle", handler));
