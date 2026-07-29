import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { Privy, type PrivyWebhookPayload } from "@/lib/privy";
import { PurchaseService } from "@/lib/services/PurchaseService";

export const config = {
  api: { bodyParser: false },
};

async function readRawBody(req: NextApiRequest): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.setEncoding("utf8");
    req.on("data", (chunk: string) => {
      data += chunk;
      if (data.length > 1024 * 1024) {
        reject(new Error("BODY_TOO_LARGE"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

/**
 * Privy webhook handler scaffold.
 *
 * Currently no consumers — when Phase 2 wires the e-sig flow into a domain
 * model (e.g. agreement_signing collection), this is where it fulfills.
 *
 * For now: verify HMAC, log, idempotent ack. This makes the simulator
 * end-to-end loop functional so future consumers can plug in.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return ApiResponse.methodNotAllowed(res, ["POST"]);
  }

  let raw: string;
  try {
    raw = await readRawBody(req);
  } catch {
    return ApiResponse.error(res, "BODY_READ_FAILED", "Could not read body", 400);
  }

  const signature =
    (req.headers["x-sim-signature"] as string | undefined) ||
    (req.headers["x-callback-token"] as string | undefined);

  const privy = Privy.client();
  if (!privy.verifyWebhookSignature(raw, signature)) {
    return ApiResponse.error(res, "INVALID_SIGNATURE", "Signature verification failed", 401);
  }

  let payload: PrivyWebhookPayload;
  try {
    payload = JSON.parse(raw) as PrivyWebhookPayload;
  } catch {
    return ApiResponse.error(res, "INVALID_JSON", "Body is not valid JSON", 400);
  }

  if (!payload.doc_id) {
    return ApiResponse.error(res, "MISSING_DOC_ID", "doc_id required", 400);
  }
  if (!payload.status) {
    return ApiResponse.error(res, "MISSING_STATUS", "status required", 400);
  }

  await Db.connect();

  console.log("[privy webhook]", payload.doc_id, payload.status);

  // If the doc is linked to a purchase, advance the checkout to payment.
  // paymentUrl will be null when paymentMethod === "manual_transfer" — the
  // user is redirected to /dashboard/purchases/[id]/pay instead.
  let purchaseUpdate: { purchaseId: string; paymentUrl: string | null } | null = null;
  if (payload.status === "SIGNED") {
    try {
      purchaseUpdate = await PurchaseService.completeSignature(payload.doc_id);
    } catch (err) {
      console.error("[privy webhook] completeSignature failed:", (err as Error).message);
    }
  }

  ApiResponse.ok(res, {
    received: true,
    docId: payload.doc_id,
    status: payload.status,
    purchase: purchaseUpdate,
  });
}
