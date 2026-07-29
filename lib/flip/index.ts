import crypto from "crypto";
import { env } from "@/lib/env";
import { SimFlipBill } from "@/lib/db/models";
import { Db } from "@/lib/db/client";

/**
 * Webhook payload shape (matches real Flip's "Bill Payment" webhook).
 * Sim and real both deliver this same shape so the handler is provider-agnostic.
 */
export type FlipWebhookPayload = {
  id: string; // billId
  bill_link_id: string; // billId (Flip aliases this on real, we copy)
  bill_title: string; // externalId (purchaseNo)
  amount: number;
  status: "SUCCESSFUL" | "FAILED" | "EXPIRED";
  sender_name?: string;
  created_at: string;
  paid_at?: string;
  payment_method?: "va" | "qris";
  bank_code?: string;
};

export type CreateBillInput = {
  amount: number;
  externalId: string;
  callbackUrl: string;
  successRedirect: string;
  paymentWindowHours?: number;
};

export type CreateBillResult = {
  billId: string;
  paymentUrl: string;
  expiresAt: Date;
  mode: "simulator" | "real";
};

export interface FlipClient {
  readonly mode: "simulator" | "real";
  createBill(input: CreateBillInput): Promise<CreateBillResult>;
  signWebhook(payload: FlipWebhookPayload): string;
  verifyWebhookSignature(rawBody: string, signature: string | undefined): boolean;
}

/* ============================================================
 * Simulator
 * ============================================================ */

class FlipSimulator implements FlipClient {
  readonly mode = "simulator" as const;

  async createBill(input: CreateBillInput): Promise<CreateBillResult> {
    await Db.connect();

    const billId = `SIMFLIP-${cryptoRandomToken(16).toUpperCase()}`;
    const paymentUrl = `${env.NEXTAUTH_URL}/sim/flip/${billId}`;
    const windowHours = input.paymentWindowHours ?? 24;
    const expiresAt = new Date(Date.now() + windowHours * 3600 * 1000);

    await SimFlipBill.create({
      billId,
      externalId: input.externalId,
      amount: input.amount,
      status: "pending",
      callbackUrl: input.callbackUrl,
      successRedirect: input.successRedirect,
      expiresAt,
    });

    return { billId, paymentUrl, expiresAt, mode: "simulator" };
  }

  signWebhook(payload: FlipWebhookPayload): string {
    return signHmac(JSON.stringify(payload), env.FLIP_SIM_SECRET);
  }

  verifyWebhookSignature(rawBody: string, signature: string | undefined): boolean {
    if (!signature) return false;
    const expected = signHmac(rawBody, env.FLIP_SIM_SECRET);
    return timingSafeEqualHex(signature, expected);
  }
}

/* ============================================================
 * Real (Phase 2 — placeholder; throws if invoked under FLIP_MODE=real
 *        without proper credentials)
 * ============================================================ */

class FlipReal implements FlipClient {
  readonly mode = "real" as const;

  async createBill(): Promise<CreateBillResult> {
    throw new Error("FLIP_REAL_NOT_IMPLEMENTED — Phase 2 work");
  }
  signWebhook(): string {
    throw new Error("FLIP_REAL_NOT_IMPLEMENTED");
  }
  verifyWebhookSignature(rawBody: string, signature: string | undefined): boolean {
    if (!env.FLIP_VALIDATION_TOKEN) return false;
    if (!signature) return false;
    const expected = signHmac(rawBody, env.FLIP_VALIDATION_TOKEN);
    return timingSafeEqualHex(signature, expected);
  }
}

/* ============================================================
 * Singleton selector
 * ============================================================ */

let _client: FlipClient | null = null;

export class Flip {
  static client(): FlipClient {
    if (_client) return _client;
    _client = env.FLIP_MODE === "real" ? new FlipReal() : new FlipSimulator();
    return _client;
  }
}

/* ============================================================
 * Utilities
 * ============================================================ */

function signHmac(body: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(body).digest("hex");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

function cryptoRandomToken(bytes: number): string {
  return crypto.randomBytes(bytes).toString("hex");
}
