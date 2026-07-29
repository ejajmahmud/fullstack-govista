import type { NextApiRequest, NextApiResponse } from "next";
import type { Session } from "next-auth";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { AuditLog, SupportKnowledge } from "@/lib/db/models";
import { SupportKnowledgeService } from "@/lib/services/SupportKnowledgeService";

interface Row {
  _id: unknown;
  title: string;
  content: string;
  category?: string | null;
  isActive: boolean;
}

async function handler(_req: NextApiRequest, res: NextApiResponse, session: Session) {
  await Db.connect();
  const rows = await SupportKnowledge.find({}).lean<Row[]>();
  let count = 0;
  for (const row of rows) {
    await SupportKnowledgeService.upsert(
      { id: session.user.id },
      {
        id: String(row._id),
        title: row.title,
        content: row.content,
        category: row.category ?? undefined,
        isActive: row.isActive,
      }
    );
    count += 1;
  }
  await AuditLog.create({
    actorId: session.user.id,
    actorEmail: session.user.email ?? "",
    action: "support.knowledge_edit",
    metadata: { op: "reembed", count },
  });
  ApiResponse.ok(res, { reembedded: count });
}

export default withMethod("POST", AuthGuards.withPermission("tickets.handle", handler));
