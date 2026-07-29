import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { PackageContentService } from "@/lib/services/PackageContentService";
import { ContentUpdateBody } from "@/lib/api/contentSchemas";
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

  if (req.method === "GET") {
    try {
      const doc = await PackageContentService.getByIdForAdmin(contentId);
      return ApiResponse.ok(res, serializeContent(doc));
    } catch (err) {
      if ((err as Error).message === "CONTENT_NOT_FOUND") return ApiResponse.notFound(res);
      throw err;
    }
  }

  if (req.method === "PATCH") {
    const parsed = ContentUpdateBody.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    try {
      const doc = await PackageContentService.update(contentId, actor, parsed.data);
      return ApiResponse.ok(res, serializeContent(doc));
    } catch (err) {
      const code = (err as Error).message;
      const map: Record<string, [number, string]> = {
        CONTENT_NOT_FOUND: [404, "Konten tidak ditemukan"],
        CONTENT_ARCHIVED: [409, "Konten sudah diarsipkan"],
        CONTENT_NOT_SIGNAL: [422, "Konten ini bukan tipe signal"],
        SIGNAL_TP_REQUIRED: [422, "Minimal 1 take profit"],
        SIGNAL_NUMBERS_INVALID: [422, "Entry dan stop loss harus angka"],
      };
      const [status, message] = map[code] ?? [500, "Gagal update konten"];
      return ApiResponse.error(res, code, message, status);
    }
  }

  // DELETE → archive
  try {
    await PackageContentService.archive(contentId, actor);
    return ApiResponse.ok(res, { archived: true });
  } catch (err) {
    if ((err as Error).message === "CONTENT_NOT_FOUND") return ApiResponse.notFound(res);
    throw err;
  }
}

export default withMethod(
  ["GET", "PATCH", "DELETE"],
  AuthGuards.withPermission("system.manage", async (req, res, session) => {
    (req as unknown as { session: typeof session }).session = session;
    return handler(req, res);
  })
);
