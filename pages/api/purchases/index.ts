import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Purchase } from "@/lib/db/models";

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res, session) => {
    await Db.connect();
    const items = await Purchase.find({ userId: session.user.id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    ApiResponse.ok(res, {
      items: items.map((p) => ({
        id: String(p._id),
        purchaseNo: p.purchaseNo,
        packageName: p.packageSnapshot.name,
        packageType: p.packageSnapshot.type,
        amount: p.amount,
        originalAmount: p.originalAmount ?? null,
        voucherCode: p.voucherCode ?? null,
        discountAmount: p.discountAmount ?? null,
        status: p.status,
        paymentMethod: p.paymentMethod,
        paymentUrl: p.flip?.paymentUrl ?? null,
        signingUrl: p.agreementSigningUrl ?? null,
        agreementSignedAt: p.agreementSignedAt ?? null,
        paidAt: p.paidAt ?? null,
        expiresAt: p.expiresAt,
        createdAt: p.createdAt,
        manualProofUploaded: !!p.manualTransfer?.proofUploadedAt,
        manualRejectionReason: p.manualTransfer?.rejectionReason ?? null,
      })),
    });
  })
);
