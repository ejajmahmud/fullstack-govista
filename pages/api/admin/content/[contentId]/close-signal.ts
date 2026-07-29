import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { PackageContentService } from "@/lib/services/PackageContentService";
import { SignalCloseBody } from "@/lib/api/contentSchemas";
import { serializeContent } from "@/lib/api/contentSerializer";

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const contentId = req.query.contentId;
  if (typeof contentId !== "string") {
    return ApiResponse.error(res, "INVALID_PARAM", "contentId required", 400);
  }

  const parsed = SignalCloseBody.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  await Db.connect();

  const session = (req as unknown as { session?: { user: { id: string; email: string } } }).session;
  if (!session) return ApiResponse.unauthorized(res);
  const actor = { adminId: session.user.id, adminEmail: session.user.email };

  try {
    const doc = await PackageContentService.closeSignal(contentId, actor, parsed.data);
    return ApiResponse.ok(res, serializeContent(doc));
  } catch (err) {
    const code = (err as Error).message;
    const map: Record<string, [number, string]> = {
      CONTENT_NOT_FOUND: [404, "Konten tidak ditemukan"],
      CONTENT_NOT_SIGNAL: [422, "Konten ini bukan tipe signal"],
      SIGNAL_NOT_ACTIVE: [409, "Signal sudah ditutup atau dibatalkan"],
    };
    const [status, message] = map[code] ?? [500, "Gagal close signal"];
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
