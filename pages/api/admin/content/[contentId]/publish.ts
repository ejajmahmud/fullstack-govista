import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { PackageContentService } from "@/lib/services/PackageContentService";
import { serializeContent } from "@/lib/api/contentSerializer";

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const contentId = req.query.contentId;
  if (typeof contentId !== "string") {
    return ApiResponse.error(res, "INVALID_PARAM", "contentId required", 400);
  }

  await Db.connect();

  const session = (req as unknown as { session?: { user: { id: string; email: string } } }).session;
  if (!session) return ApiResponse.unauthorized(res);
  const actor = { adminId: session.user.id, adminEmail: session.user.email };

  try {
    const doc = await PackageContentService.publish(contentId, actor);
    return ApiResponse.ok(res, serializeContent(doc));
  } catch (err) {
    const code = (err as Error).message;
    const map: Record<string, [number, string]> = {
      CONTENT_NOT_FOUND: [404, "Konten tidak ditemukan"],
      CONTENT_ARCHIVED: [409, "Konten sudah diarsipkan"],
    };
    const [status, message] = map[code] ?? [500, "Gagal publish"];
    return ApiResponse.error(res, code, message, status);
  }
}

export default withMethod(
  "POST",
  AuthGuards.withPermission("system.manage", async (req, res, session) => {
    (req as unknown as { session: typeof session }).session = session;
    return handler(req, res);
  })
);
