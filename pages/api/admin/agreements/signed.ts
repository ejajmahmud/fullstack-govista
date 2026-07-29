import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Purchase, SimPrivyDoc, User } from "@/lib/db/models";
import type { Types } from "mongoose";

/**
 * Admin: list signed e-sig docs (used by /admin/agreements "Dokumen tanda tangan" tab).
 *
 * Surfaces every Privy doc — covers both purchase-linked agreements and
 * standalone test docs from /admin/simulators. Includes the linked purchase +
 * signer/user context so admin can audit who signed what.
 */
export default withMethod(
  "GET",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    await Db.connect();

    const status = typeof req.query.status === "string" ? req.query.status : "all";
    const filter: Record<string, unknown> = {};
    if (status === "signed") filter.status = "signed";
    else if (status === "pending") filter.status = { $in: ["sent", "viewed"] };
    else if (status === "expired") filter.status = { $in: ["expired", "rejected"] };

    const docs = await SimPrivyDoc.find(filter).sort({ createdAt: -1 }).limit(200).lean();

    // Resolve linked purchases + users in one round trip each
    const purchaseIds = docs
      .map((d) => d.purchaseId)
      .filter((id): id is Types.ObjectId => !!id);
    const userIds = docs.map((d) => d.userId).filter((id): id is Types.ObjectId => !!id);

    const [purchases, users] = await Promise.all([
      purchaseIds.length
        ? Purchase.find({ _id: { $in: purchaseIds } })
            .select("_id purchaseNo packageSnapshot status amount agreementVersion")
            .lean()
        : [],
      userIds.length
        ? User.find({ _id: { $in: userIds } })
            .select("_id email fullName")
            .lean()
        : [],
    ]);

    const purchaseMap = new Map(purchases.map((p) => [String(p._id), p]));
    const userMap = new Map(users.map((u) => [String(u._id), u]));

    const items = docs.map((d) => {
      const linkedPurchase = d.purchaseId ? purchaseMap.get(String(d.purchaseId)) : null;
      const linkedUser = d.userId ? userMap.get(String(d.userId)) : null;
      return {
        docId: d.docId,
        templateName: d.templateName,
        status: d.status,
        signedAt: d.signedAt ?? null,
        expiresAt: d.expiresAt,
        createdAt: d.createdAt,
        signers: d.signers.map((s) => ({
          name: s.name,
          email: s.email,
          signedAt: s.signedAt ?? null,
        })),
        purchase: linkedPurchase
          ? {
              id: String(linkedPurchase._id),
              purchaseNo: linkedPurchase.purchaseNo,
              packageName: linkedPurchase.packageSnapshot?.name,
              amount: linkedPurchase.amount,
              status: linkedPurchase.status,
              agreementVersion: linkedPurchase.agreementVersion ?? null,
            }
          : null,
        user: linkedUser
          ? {
              id: String(linkedUser._id),
              email: linkedUser.email,
              fullName: linkedUser.fullName,
            }
          : null,
      };
    });

    ApiResponse.ok(res, { items });
  })
);
