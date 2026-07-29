import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { ProductService } from "@/lib/services/ProductService";
import { PACKAGE_TYPES, UserWpa } from "@/lib/db/models";

const Query = z.object({ type: z.enum(PACKAGE_TYPES).optional() });

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res) => {
    const parsed = Query.safeParse({
      type: typeof req.query.type === "string" ? req.query.type : undefined,
    });
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    const items = await ProductService.listActiveForUsers(parsed.data.type);

    // Hydrate WPA info (Penanggung Jawab) for each product
    const wpaIds = Array.from(
      new Set(items.map((p) => p.responsiblePersonId).filter(Boolean).map(String))
    );
    const wpas = wpaIds.length
      ? await UserWpa.find({ _id: { $in: wpaIds } })
          .select("name licenseNumber")
          .lean()
      : [];
    const wpaMap = new Map(
      wpas.map((w) => [String(w._id), { name: w.name, licenseNumber: w.licenseNumber }])
    );

    ApiResponse.ok(res, {
      items: items.map((p) => ({
        id: String(p._id),
        name: p.name,
        type: p.type,
        price: p.price,
        durationDays: p.durationDays,
        imageKey: p.imageKey ?? null,
        responsiblePerson: p.responsiblePersonId
          ? wpaMap.get(String(p.responsiblePersonId)) ?? null
          : null,
      })),
    });
  })
);
