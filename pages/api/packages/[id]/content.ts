import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { PackageContentService } from "@/lib/services/PackageContentService";
import { ServicePackage, UserWpa } from "@/lib/db/models";
import { serializeContent } from "@/lib/api/contentSerializer";
import { PACKAGE_CONTENT_TYPES } from "@/lib/db/types";

const Query = z.object({
  type: z.enum(PACKAGE_CONTENT_TYPES).optional(),
});

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);

    const parsed = Query.safeParse(req.query);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    try {
      const items = await PackageContentService.listForSubscriber(
        id,
        session.user.id,
        session.user.role,
        parsed.data
      );
      const pkg = await ServicePackage.findById(id)
        .select("name type imageKey responsiblePersonId")
        .lean();
      const responsiblePerson = pkg?.responsiblePersonId
        ? await UserWpa.findById(pkg.responsiblePersonId)
            .select("name licenseNumber")
            .lean()
        : null;
      return ApiResponse.ok(res, {
        package: pkg
          ? {
              id: String(pkg._id),
              name: pkg.name,
              type: pkg.type,
              imageKey: pkg.imageKey ?? null,
              responsiblePerson: responsiblePerson
                ? { name: responsiblePerson.name, licenseNumber: responsiblePerson.licenseNumber }
                : null,
            }
          : null,
        items: items.map(serializeContent),
      });
    } catch (err) {
      if ((err as Error).message === "NO_SUBSCRIPTION") {
        return ApiResponse.forbidden(res, "Anda belum berlangganan paket ini");
      }
      throw err;
    }
  })
);
