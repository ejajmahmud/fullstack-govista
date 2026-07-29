import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { SimFlipBill } from "@/lib/db/models";
import { env } from "@/lib/env";
import { Flip, type FlipWebhookPayload } from "@/lib/flip";

const ACTIONS = new Set(["paid", "failed", "expired"]);

const STATUS_MAP: Record<string, FlipWebhookPayload["status"]> = {
  paid: "SUCCESSFUL",
  failed: "FAILED",
  expired: "EXPIRED",
};

export default withMethod("POST", async (req: NextApiRequest, res: NextApiResponse) => {
  if (env.FLIP_MODE !== "simulator") {
    return ApiResponse.notFound(res, "Simulator disabled in real mode");
  }

  const { billId, action } = req.query;
  if (typeof billId !== "string" || typeof action !== "string" || !ACTIONS.has(action)) {
    return ApiResponse.error(res, "INVALID_PARAM", "billId and action(paid|failed|expired) required", 400);
  }

  await Db.connect();

  const bill = await SimFlipBill.findOne({ billId });
  if (!bill) return ApiResponse.notFound(res, "Bill not found");

  // Idempotency: if bill already in the same target status, allow webhook retry.
  // (E.g. user clicked paid, webhook delivery failed, click again to retry.)
  // Reject only if bill is in a *different* terminal state.
  const targetStatus = action === "paid" ? "paid" : action === "failed" ? "failed" : "expired";
  if (bill.status !== "pending" && bill.status !== targetStatus) {
    return ApiResponse.error(res, "BILL_TERMINAL", `Bill already ${bill.status}`, 409);
  }

  const now = new Date();
  if (bill.status === "pending") {
    if (action === "paid") {
      bill.status = "paid";
      bill.paidAt = now;
    } else if (action === "failed") {
      bill.status = "failed";
    } else {
      bill.status = "expired";
    }
    await bill.save();
  }
  // else: same target status → fall through and re-fire webhook (idempotent on receiver)

  // Build webhook payload + sign + loop back to /api/webhooks/flip
  const payload: FlipWebhookPayload = {
    id: bill.billId,
    bill_link_id: bill.billId,
    bill_title: bill.externalId,
    amount: bill.amount,
    status: STATUS_MAP[action],
    sender_name: "Simulator",
    created_at: bill.createdAt.toISOString(),
    paid_at: action === "paid" ? now.toISOString() : undefined,
    payment_method: action === "paid" ? "va" : undefined,
  };

  const flip = Flip.client();
  const signature = flip.signWebhook(payload);

  let webhookResult: unknown = null;
  try {
    const r = await fetch(bill.callbackUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-sim-signature": signature,
      },
      body: JSON.stringify(payload),
    });
    webhookResult = await r.json().catch(() => ({ status: r.status }));
  } catch (err) {
    return ApiResponse.serverError(res, "Webhook delivery failed: " + (err as Error).message);
  }

  ApiResponse.ok(res, {
    billId,
    action,
    successRedirect: bill.successRedirect,
    webhook: webhookResult,
  });
});
