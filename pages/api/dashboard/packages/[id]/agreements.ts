import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Purchase } from "@/lib/db/models";

/**
 * List perjanjian (signed e-agreements) yang user tandatangani saat membeli paket ini.
 * Satu paket bisa punya multiple agreements karena user mungkin beli ulang
 * (renewal) — masing-masing purchase punya snapshot version sendiri.
 */
export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);

    await Db.connect();

    const purchases = await Purchase.find({
      userId: session.user.id,
      packageId: id,
      agreementSignedAt: { $exists: true, $ne: null },
    })
      .sort({ agreementSignedAt: -1 })
      .select("purchaseNo agreementVersion agreementSignedAt agreementDocId status paidAt packageSnapshot.name")
      .lean();

    ApiResponse.ok(res, {
      items: purchases.map((p) => ({
        purchaseId: String(p._id),
        purchaseNo: p.purchaseNo,
        packageName: p.packageSnapshot.name,
        agreementVersion: p.agreementVersion ?? null,
        agreementSignedAt: p.agreementSignedAt ?? null,
        agreementDocId: p.agreementDocId ?? null,
        purchaseStatus: p.status,
        paidAt: p.paidAt ?? null,
        previewUrl: `/api/purchases/${String(p._id)}/agreement-pdf`,
        downloadUrl: `/api/purchases/${String(p._id)}/agreement-pdf?download=1`,
      })),
    });
  })
);
