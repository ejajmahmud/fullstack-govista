import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { LocalStorage } from "@/lib/storage/local";
import { Purchase, SimPrivyDoc } from "@/lib/db/models";

/**
 * Stream signed e-perjanjian PDF untuk purchase tertentu.
 * Auth: hanya owner purchase, atau admin. Cek pakai session.user.id vs purchase.userId.
 * Query `download=1` → Content-Disposition: attachment (force download).
 */
export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req: NextApiRequest, res: NextApiResponse, session) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }

    await Db.connect();

    const purchase = await Purchase.findById(id)
      .select("userId agreementDocId purchaseNo packageSnapshot.name")
      .lean();
    if (!purchase) return ApiResponse.notFound(res);
    if (
      String(purchase.userId) !== session.user.id &&
      session.user.role !== "super_admin" &&
      session.user.role !== "customer_service"
    ) {
      return ApiResponse.forbidden(res);
    }
    if (!purchase.agreementDocId) {
      return ApiResponse.notFound(res, "Belum ada perjanjian yang ditandatangani");
    }

    const doc = await SimPrivyDoc.findOne({ docId: purchase.agreementDocId }).lean();
    if (!doc?.fileKey) return ApiResponse.notFound(res, "File perjanjian tidak ada");

    if (!(await LocalStorage.exists(doc.fileKey))) {
      return ApiResponse.notFound(res, "File perjanjian tidak ditemukan di server");
    }

    const stat = await LocalStorage.stat(doc.fileKey);
    const isDownload = req.query.download === "1";
    const safeName = `perjanjian-${purchase.purchaseNo}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", stat.size.toString());
    res.setHeader(
      "Content-Disposition",
      `${isDownload ? "attachment" : "inline"}; filename="${safeName}"`
    );
    res.setHeader("Cache-Control", "private, max-age=0, no-store");

    const stream = LocalStorage.stream(doc.fileKey);
    await new Promise<void>((resolve, reject) => {
      stream.on("error", reject);
      stream.on("end", () => resolve());
      stream.pipe(res);
    });
  })
);
