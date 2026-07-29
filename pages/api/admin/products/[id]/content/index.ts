import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { PackageContentService } from "@/lib/services/PackageContentService";
import { ContentCreateBody } from "@/lib/api/contentSchemas";
import { serializeContent } from "@/lib/api/contentSerializer";
import { PACKAGE_CONTENT_TYPES } from "@/lib/db/types";

const ListQuery = z.object({
  type: z.enum(PACKAGE_CONTENT_TYPES).optional(),
  status: z.enum(["draft", "published", "archived", "all"]).optional(),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const id = req.query.id;
  if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);

  await Db.connect();

  if (req.method === "GET") {
    const parsed = ListQuery.safeParse(req.query);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());
    const items = await PackageContentService.listForAdmin(id, parsed.data);
    return ApiResponse.ok(res, { items: items.map(serializeContent) });
  }

  // POST create
  const parsed = ContentCreateBody.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  const session = (req as unknown as { session?: { user: { id: string; email: string } } }).session;
  if (!session) return ApiResponse.unauthorized(res);

  try {
    const doc = await PackageContentService.create(
      id,
      { adminId: session.user.id, adminEmail: session.user.email },
      parsed.data
    );
    return ApiResponse.ok(res, serializeContent(doc), 201);
  } catch (err) {
    const code = (err as Error).message;
    const map: Record<string, [number, string]> = {
      PACKAGE_NOT_FOUND: [404, "Paket tidak ditemukan"],
      SIGNAL_REQUIRED: [422, "Detail signal wajib diisi untuk type=signal"],
      SIGNAL_TP_REQUIRED: [422, "Minimal 1 take profit"],
      SIGNAL_NUMBERS_INVALID: [422, "Entry dan stop loss harus angka"],
    };
    const [status, message] = map[code] ?? [500, "Gagal membuat konten"];
    return ApiResponse.error(res, code, message, status);
  }
}

export default withMethod(
  ["GET", "POST"],
  AuthGuards.withPermission("packages.manage", async (req, res, session) => {
    (req as unknown as { session: typeof session }).session = session;
    return handler(req, res);
  })
);
