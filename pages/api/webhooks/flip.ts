import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { Flip, type FlipWebhookPayload } from "@/lib/flip";
import { PurchaseService } from "@/lib/services/PurchaseService";
import { InvoiceService } from "@/lib/services/InvoiceService";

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

  // Sim mode uses x-sim-signature; real Flip uses x-callback-token (per their docs).
  const signature =
    (req.headers["x-sim-signature"] as string | undefined) ||
    (req.headers["x-callback-token"] as string | undefined);

  const flip = Flip.client();
  if (!flip.verifyWebhookSignature(raw, signature)) {
    return ApiResponse.error(res, "INVALID_SIGNATURE", "Signature verification failed", 401);
  }

  let payload: FlipWebhookPayload;
  try {
    payload = JSON.parse(raw) as FlipWebhookPayload;
  } catch {
    return ApiResponse.error(res, "INVALID_JSON", "Body is not valid JSON", 400);
  }

  if (!payload.bill_link_id && !payload.id) {
    return ApiResponse.error(res, "MISSING_BILL_ID", "bill_link_id required", 400);
  }
  if (!payload.status) {
    return ApiResponse.error(res, "MISSING_STATUS", "status required", 400);
  }

  await Db.connect();

  // Dispatch by externalId prefix:
  // - PUR-* → PurchaseService
  // - INV-* → InvoiceService
  const externalId = payload.bill_title ?? "";
  const isInvoice = externalId.startsWith("INV-");

  try {
    const result = isInvoice
      ? await InvoiceService.fulfillFromWebhook(payload)
      : await PurchaseService.fulfillFromWebhook(payload);
    return ApiResponse.ok(res, { kind: isInvoice ? "invoice" : "purchase", ...result });
  } catch (err) {
    console.error("[webhook flip] error:", err);
    return ApiResponse.serverError(res, (err as Error).message);
  }
}
