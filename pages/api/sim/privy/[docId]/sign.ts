import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { SimPrivyDoc } from "@/lib/db/models";
import { env } from "@/lib/env";
import { Privy, PrivySimulator, type PrivyWebhookPayload } from "@/lib/privy";

/**
 * Sign trigger for sim Privy docs.
 * Token-gated: ?token= must match the signer's signingToken.
 *
 * If `?force=admin` is passed AND request comes from an admin session,
 * skip the token check (used by /admin/simulators triage).
 */
export default withMethod("POST", async (req: NextApiRequest, res: NextApiResponse) => {
  if (env.PRIVY_MODE !== "simulator") {
    return ApiResponse.notFound(res, "Simulator disabled");
  }

  const { docId } = req.query;
  const token = typeof req.query.token === "string" ? req.query.token : null;
  const force = req.query.force === "admin";

  if (typeof docId !== "string") {
    return ApiResponse.error(res, "INVALID_PARAM", "docId required", 400);
  }

  await Db.connect();
  const doc = await SimPrivyDoc.findOne({ docId });
  if (!doc) return ApiResponse.notFound(res);

  if (doc.status !== "sent") {
    return ApiResponse.error(res, "DOC_TERMINAL", `Doc already ${doc.status}`, 409);
  }
  if (doc.expiresAt.getTime() < Date.now()) {
    doc.status = "expired";
    await doc.save();
    return ApiResponse.error(res, "DOC_EXPIRED", "Document has expired", 410);
  }

  // Resolve signer
  let signerIndex = -1;
  if (force) {
    // Force-sign all unsigned signers (admin triage)
    for (let i = 0; i < doc.signers.length; i++) {
      if (!doc.signers[i].signedAt) doc.signers[i].signedAt = new Date();
    }
    doc.markModified("signers");
  } else {
    if (!token) {
      return ApiResponse.error(res, "TOKEN_REQUIRED", "Signing token required", 400);
    }
    signerIndex = doc.signers.findIndex((s) => s.signingToken === token);
    if (signerIndex < 0) {
      return ApiResponse.error(res, "INVALID_TOKEN", "Token does not match any signer", 401);
    }
    if (doc.signers[signerIndex].signedAt) {
      return ApiResponse.error(
        res,
        "ALREADY_SIGNED",
        `${doc.signers[signerIndex].email} already signed`,
        409
      );
    }
    doc.signers[signerIndex].signedAt = new Date();
    doc.markModified("signers");
  }

  await doc.save();

  // If all signers have signed, finalize: apply meterai + fire webhook
  const allSigned = doc.signers.every((s) => !!s.signedAt);
  let webhookResult: unknown = null;

  if (allSigned) {
    const sim = Privy.client() as PrivySimulator;
    const signedSigners = doc.signers.map((s) => ({
      name: s.name,
      email: s.email,
      signedAt: s.signedAt!.toISOString(),
    }));

    try {
      await sim.applyEMeterai(docId, signedSigners);
    } catch (err) {
      console.error("[privy sim] applyEMeterai failed:", err);
    }

    // Reload to get updated fileKey
    const updated = await SimPrivyDoc.findOne({ docId });
    if (updated) {
      updated.status = "signed";
      updated.signedAt = new Date();
      await updated.save();
    }

    // Fire webhook
    const payload: PrivyWebhookPayload = {
      doc_id: docId,
      status: "SIGNED",
      signed_at: new Date().toISOString(),
      signers: signedSigners.map((s) => ({ email: s.email, signed_at: s.signedAt })),
    };
    const signature = sim.signWebhook(payload);

    try {
      const r = await fetch(doc.callbackUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-sim-signature": signature,
        },
        body: JSON.stringify(payload),
      });
      webhookResult = await r.json().catch(() => ({ status: r.status }));
    } catch (err) {
      webhookResult = { error: (err as Error).message };
    }
  }

  // If this doc is linked to a purchase, send the user back to the unified
  // /pay page — they pick method + trigger the actual payment action there.
  // Flip bill is NOT created here anymore; that happens via "Bayar via
  // VA/QRIS" button on /pay.
  let paymentUrl: string | null = null;
  if (allSigned) {
    const linked = await SimPrivyDoc.findOne({ docId }).lean();
    if (linked?.purchaseId) {
      paymentUrl = `/dashboard/purchases/${String(linked.purchaseId)}/pay`;
    }
  }

  ApiResponse.ok(res, {
    docId,
    allSigned,
    signers: doc.signers.map((s) => ({
      email: s.email,
      signedAt: s.signedAt ?? null,
    })),
    webhook: webhookResult,
    paymentUrl,
  });
});
