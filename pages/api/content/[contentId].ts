import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { PackageContentService } from "@/lib/services/PackageContentService";
import { serializeContent } from "@/lib/api/contentSerializer";

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res, session) => {
    const contentId = req.query.contentId;
    if (typeof contentId !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "contentId required", 400);
    }

    await Db.connect();

    try {
      const doc = await PackageContentService.getForSubscriber(
        contentId,
        session.user.id,
        session.user.role
      );
      return ApiResponse.ok(res, serializeContent(doc));
    } catch (err) {
      const code = (err as Error).message;
      if (code === "CONTENT_NOT_FOUND") return ApiResponse.notFound(res);
      if (code === "NO_SUBSCRIPTION") {
        return ApiResponse.forbidden(res, "Anda belum berlangganan paket ini");
      }
      throw err;
    }
  })
);
