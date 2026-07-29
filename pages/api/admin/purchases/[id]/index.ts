import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Purchase, User, Subscription } from "@/lib/db/models";

export default withMethod(
  "GET",
  AuthGuards.withPermission("purchases.review", async (req, res) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }
    await Db.connect();

    const p = await Purchase.findById(id).lean();
    if (!p) return ApiResponse.notFound(res);
    const user = await User.findById(p.userId).select("fullName email phone status").lean();
    const sub = await Subscription.findOne({ purchaseId: p._id }).select("status endDate").lean();

    ApiResponse.ok(res, {
      id: String(p._id),
      purchaseNo: p.purchaseNo,
      packageId: String(p.packageId),
      packageSnapshot: p.packageSnapshot,
      amount: p.amount,
      status: p.status,
      paymentMethod: p.paymentMethod,
      flip: p.flip ?? null,
      manualTransfer: p.manualTransfer
        ? {
            proofKey: p.manualTransfer.proofKey ?? null,
            proofMime: p.manualTransfer.proofMime ?? null,
            proofUploadedAt: p.manualTransfer.proofUploadedAt ?? null,
            reviewedAt: p.manualTransfer.reviewedAt ?? null,
            rejectionReason: p.manualTransfer.rejectionReason ?? null,
          }
        : null,
      agreementSignedAt: p.agreementSignedAt ?? null,
      paidAt: p.paidAt ?? null,
      createdAt: p.createdAt,
      expiresAt: p.expiresAt,
      user: user
        ? {
            id: String(user._id),
            fullName: user.fullName,
            email: user.email,
            phone: user.phone,
            status: user.status,
          }
        : null,
      subscription: sub
        ? {
            status: sub.status,
            endDate: sub.endDate,
          }
        : null,
    });
  })
);
