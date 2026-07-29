import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Purchase } from "@/lib/db/models";

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }
    await Db.connect();

    const p = await Purchase.findById(id).lean();
    if (!p) return ApiResponse.notFound(res);
    if (
      String(p.userId) !== session.user.id &&
      session.user.role !== "super_admin" &&
      session.user.role !== "customer_service"
    ) {
      return ApiResponse.forbidden(res);
    }

    const isSigned = !!p.agreementSignedAt;
    const hasFlipBill = !!p.flip?.billId && !!p.flip?.paymentUrl;
    const hasProof = !!p.manualTransfer?.proofKey;

    // Method can still be switched while no payment artifact exists yet.
    const methodMutable =
      (p.status === "awaiting_signature" || p.status === "pending") &&
      !hasFlipBill &&
      !hasProof;

    // Computed UI gates — drives button enabled/disabled on /pay page.
    const canSign = p.status === "awaiting_signature" && !isSigned;
    const canGenerateBill =
      p.status === "pending" &&
      isSigned &&
      p.paymentMethod === "flip" &&
      !hasFlipBill;
    const canSubmitProof =
      (p.status === "pending" || p.status === "awaiting_review") &&
      isSigned &&
      p.paymentMethod === "manual_transfer";

    ApiResponse.ok(res, {
      id: String(p._id),
      purchaseNo: p.purchaseNo,
      packageId: String(p.packageId),
      packageName: p.packageSnapshot.name,
      packageType: p.packageSnapshot.type,
      packageDurationDays: p.packageSnapshot.durationDays,
      amount: p.amount,
      originalAmount: p.originalAmount ?? null,
      voucherCode: p.voucherCode ?? null,
      discountPct: p.discountPct ?? null,
      discountAmount: p.discountAmount ?? null,
      status: p.status,
      paymentMethod: p.paymentMethod,
      paymentUrl: p.flip?.paymentUrl ?? null,
      signingUrl: p.agreementSigningUrl ?? null,
      agreementSignedAt: p.agreementSignedAt ?? null,
      agreementVersion: p.agreementVersion ?? null,
      paidAt: p.paidAt ?? null,
      expiresAt: p.expiresAt,
      createdAt: p.createdAt,
      manualTransfer: p.manualTransfer
        ? {
            hasProof,
            proofKey: p.manualTransfer.proofKey ?? null,
            proofUploadedAt: p.manualTransfer.proofUploadedAt ?? null,
            reviewedAt: p.manualTransfer.reviewedAt ?? null,
            rejectionReason: p.manualTransfer.rejectionReason ?? null,
          }
        : null,
      flip: {
        hasBill: hasFlipBill,
        paymentUrl: p.flip?.paymentUrl ?? null,
      },
      methodMutable,
      canSign,
      canGenerateBill,
      canSubmitProof,
    });
  })
);
