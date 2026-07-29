import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { ProductService } from "@/lib/services/ProductService";

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res) => {
    const id = req.query.id;
    if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);

    await Db.connect();

    const item = await ProductService.getActiveForUserById(id);
    if (!item) return ApiResponse.notFound(res);

    ApiResponse.ok(res, {
      id: String(item._id),
      name: item.name,
      type: item.type,
      description: item.description,
      imageKey: item.imageKey ?? null,
      price: item.price,
      currency: item.currency,
      durationDays: item.durationDays,
      features: item.features,
    });
  })
);
