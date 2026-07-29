import crypto from "crypto";
import { env } from "@/lib/env";
import { Db } from "@/lib/db/client";
import { SimFlipDisbursement } from "@/lib/db/models";

export type CreateDisbursementInput = {
  externalId: string;
  amount: number;
  beneficiaryAccountNumber: string;
  beneficiaryBank: string;
  beneficiaryName: string;
  callbackUrl?: string;
};

export type CreateDisbursementResult = {
  disbursementId: string;
  status: "pending" | "completed" | "failed";
  mode: "simulator" | "real";
};

export interface FlipDisbursementClient {
  readonly mode: "simulator" | "real";
  /** Initiate a disbursement (transfer) to a beneficiary account. */
  createDisbursement(input: CreateDisbursementInput): Promise<CreateDisbursementResult>;
}

class FlipDisbursementSimulator implements FlipDisbursementClient {
  readonly mode = "simulator" as const;

  async createDisbursement(input: CreateDisbursementInput): Promise<CreateDisbursementResult> {
    await Db.connect();
    const disbursementId = `SIMDISB-${crypto.randomBytes(12).toString("hex").toUpperCase()}`;

    // Simulator: instant complete (no async polling/webhook needed for now)
    await SimFlipDisbursement.create({
      disbursementId,
      externalId: input.externalId,
      amount: input.amount,
      beneficiaryAccountNumber: input.beneficiaryAccountNumber,
      beneficiaryBank: input.beneficiaryBank,
      beneficiaryName: input.beneficiaryName,
      callbackUrl: input.callbackUrl,
      status: "completed",
      completedAt: new Date(),
    });

    return { disbursementId, status: "completed", mode: "simulator" };
  }
}

class FlipDisbursementReal implements FlipDisbursementClient {
  readonly mode = "real" as const;

  async createDisbursement(): Promise<CreateDisbursementResult> {
    throw new Error("FLIP_DISBURSEMENT_REAL_NOT_IMPLEMENTED — Phase 2 work");
  }
}

let _client: FlipDisbursementClient | null = null;

export class FlipDisbursement {
  static client(): FlipDisbursementClient {
    if (_client) return _client;
    _client = env.FLIP_MODE === "real" ? new FlipDisbursementReal() : new FlipDisbursementSimulator();
    return _client;
  }
}
