import crypto from "crypto";
import path from "path";
import { env } from "@/lib/env";
import { SimPrivyDoc, Purchase, ServicePackage, UserWpa } from "@/lib/db/models";
import { Db } from "@/lib/db/client";
import { LocalStorage } from "@/lib/storage/local";
import {
  AgreementPdfRenderer,
  type AgreementPdfInput,
  type SignedSigner,
} from "@/lib/pdf/AgreementPdfRenderer";
import { AgreementDocxRenderer, type PerjanjianInput } from "@/lib/pdf/AgreementDocxRenderer";
import { MeteraiOverlay, type SignerCaption } from "@/lib/pdf/MeteraiOverlay";

/**
 * Privy webhook payload (matches the shape Privy real adapter would send).
 * Sim and real both deliver this same shape so the handler is provider-agnostic.
 */
export type PrivyWebhookPayload = {
  doc_id: string;
  status: "SIGNED" | "EXPIRED" | "REJECTED";
  signed_at?: string;
  signers: Array<{ email: string; signed_at?: string }>;
};

export type SubmitDocInput = {
  templateName: string;
  /** Document title shown in PDF header */
  title: string;
  /** Document body — markdown-ish with {{ variable }} substitution */
  body: string;
  /** Variables substituted into body */
  variables: Record<string, string>;
  /** Doc identifier (e.g. agreement version) shown in PDF header */
  documentVersion: string;
  signers: Array<{ email: string; name: string; role?: string }>;
  callbackUrl: string;
  ttlHours?: number;
  /** Optional link to a Purchase that triggered this signing */
  purchaseId?: string;
  /** Optional link to the User who is signing */
  userId?: string;
};

export type SubmitDocResult = {
  docId: string;
  signingUrl: string;
  /** Per-signer URL with token query for secure signing */
  signerUrls: Array<{ email: string; url: string }>;
  expiresAt: Date;
  mode: "simulator" | "real";
};

/** Input untuk flow purchase agreement (pakai template docx + materai resmi). */
export type SubmitPurchaseAgreementInput = {
  perjanjian: PerjanjianInput;
  /** Klien yang akan TTD (biasanya cuma 1 signer). */
  signer: { email: string; name: string };
  /** Versi agreement (untuk audit trail). */
  documentVersion: string;
  callbackUrl: string;
  ttlHours?: number;
  purchaseId?: string;
  userId?: string;
};

export interface PrivyClient {
  readonly mode: "simulator" | "real";
  submitDocumentForSigning(input: SubmitDocInput): Promise<SubmitDocResult>;
  /** New flow: render dari template docx + libreoffice + simpan SimPrivyDoc. */
  submitPurchaseAgreement(input: SubmitPurchaseAgreementInput): Promise<SubmitDocResult>;
  signWebhook(payload: PrivyWebhookPayload): string;
  verifyWebhookSignature(rawBody: string, signature: string | undefined): boolean;
}

export class PrivySimulator implements PrivyClient {
  readonly mode = "simulator" as const;

  async submitDocumentForSigning(input: SubmitDocInput): Promise<SubmitDocResult> {
    await Db.connect();
    const docId = `SIMPRIVY-${crypto.randomBytes(12).toString("hex").toUpperCase()}`;
    const signingUrl = `${env.NEXTAUTH_URL}/sim/privy/${docId}`;
    const ttlHours = input.ttlHours ?? 168;
    const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000);
    const issuedAt = new Date();

    // 1. Render PDF
    const renderInput: AgreementPdfInput = {
      version: input.documentVersion,
      title: input.title,
      body: input.body,
      variables: input.variables,
      signers: input.signers.map((s) => ({
        name: s.name,
        email: s.email,
        role: s.role,
      })),
      issuedAt: issuedAt.toISOString(),
    };
    const pdfBytes = await AgreementPdfRenderer.render(renderInput);

    // 2. Save PDF to storage
    const fileKey = path.posix.join("sim", "privy", `${docId}.pdf`);
    await LocalStorage.save(fileKey, Buffer.from(pdfBytes));

    // 3. Persist doc + per-signer tokens
    const signers = input.signers.map((s) => ({
      email: s.email,
      name: s.name,
      signingToken: crypto.randomBytes(16).toString("hex"),
    }));

    await SimPrivyDoc.create({
      docId,
      templateName: input.templateName,
      variables: input.variables,
      signers,
      fileKey,
      callbackUrl: input.callbackUrl,
      expiresAt,
      status: "sent",
      purchaseId: input.purchaseId,
      userId: input.userId,
    });

    const signerUrls = signers.map((s) => ({
      email: s.email,
      url: `${signingUrl}?token=${s.signingToken}`,
    }));

    return { docId, signingUrl, signerUrls, expiresAt, mode: "simulator" };
  }

  /**
   * Purchase agreement flow: render docx template via LibreOffice headless.
   * Steps mirip submitDocumentForSigning tapi PDF source = template docx.
   */
  async submitPurchaseAgreement(
    input: SubmitPurchaseAgreementInput
  ): Promise<SubmitDocResult> {
    await Db.connect();
    const docId = `SIMPRIVY-${crypto.randomBytes(12).toString("hex").toUpperCase()}`;
    const signingUrl = `${env.NEXTAUTH_URL}/sim/privy/${docId}`;
    const ttlHours = input.ttlHours ?? 168;
    const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000);

    // 1. Render PDF dari template docx (libreoffice convert)
    const pdfBytes = await AgreementDocxRenderer.renderForPurchase(input.perjanjian);

    // 2. Save PDF to storage
    const fileKey = path.posix.join("sim", "privy", `${docId}.pdf`);
    await LocalStorage.save(fileKey, Buffer.from(pdfBytes));

    // 3. Persist doc + signer token
    const signers = [
      {
        email: input.signer.email,
        name: input.signer.name,
        signingToken: crypto.randomBytes(16).toString("hex"),
      },
    ];
    await SimPrivyDoc.create({
      docId,
      templateName: `purchase_agreement_${input.perjanjian.package.nomenclature}`,
      variables: {
        purchaseNo: input.perjanjian.purchase.purchaseNo,
        packageName: input.perjanjian.package.name,
        agreementVersion: input.documentVersion,
      },
      signers,
      fileKey,
      callbackUrl: input.callbackUrl,
      expiresAt,
      status: "sent",
      purchaseId: input.purchaseId,
      userId: input.userId,
    });

    const signerUrls = [
      { email: input.signer.email, url: `${signingUrl}?token=${signers[0].signingToken}` },
    ];

    return { docId, signingUrl, signerUrls, expiresAt, mode: "simulator" };
  }

  /**
   * Apply real materai stamp overlay onto original PDF and save as
   * `<docId>-signed.pdf`. Tidak ada watermark "simulator".
   *
   * Resolves WPA caption via SimPrivyDoc.purchaseId -> Purchase -> Package -> UserWpa.
   * Klien caption = signers[0].
   */
  async applyEMeterai(docId: string, signers: SignedSigner[]): Promise<string> {
    await Db.connect();
    const doc = await SimPrivyDoc.findOne({ docId });
    if (!doc || !doc.fileKey) throw new Error("DOC_NOT_FOUND_OR_NO_FILE");

    const klienSigner = signers[0];
    const klienCap: SignerCaption = {
      name: klienSigner?.name ?? "Klien",
      signedAt: klienSigner?.signedAt ?? new Date().toISOString(),
    };

    // Default WPA caption — diisi kalau purchase reachable
    let wpaCap: SignerCaption = {
      name: "Wakil Penasihat Berjangka",
      signedAt: klienCap.signedAt,
    };
    if (doc.purchaseId) {
      const purchase = await Purchase.findById(doc.purchaseId)
        .select("packageId")
        .lean();
      if (purchase) {
        const pkg = await ServicePackage.findById(purchase.packageId)
          .select("responsiblePersonId")
          .lean();
        if (pkg?.responsiblePersonId) {
          const wpa = await UserWpa.findById(pkg.responsiblePersonId)
            .select("name")
            .lean();
          if (wpa) wpaCap = { name: wpa.name, signedAt: klienCap.signedAt };
        }
      }
    }

    const original = await LocalStorage.read(doc.fileKey);
    const signedBytes = await MeteraiOverlay.apply(new Uint8Array(original), wpaCap, klienCap);
    const signedKey = doc.fileKey.replace(/\.pdf$/, "-signed.pdf");
    await LocalStorage.save(signedKey, Buffer.from(signedBytes));
    doc.fileKey = signedKey;
    await doc.save();
    return signedKey;
  }

  signWebhook(payload: PrivyWebhookPayload): string {
    const secret = env.PRIVY_SIM_SECRET || env.NEXTAUTH_SECRET;
    return crypto.createHmac("sha256", secret).update(JSON.stringify(payload)).digest("hex");
  }

  verifyWebhookSignature(rawBody: string, signature: string | undefined): boolean {
    if (!signature) return false;
    const secret = env.PRIVY_SIM_SECRET || env.NEXTAUTH_SECRET;
    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
    if (signature.length !== expected.length) return false;
    try {
      return crypto.timingSafeEqual(
        Buffer.from(signature, "hex"),
        Buffer.from(expected, "hex")
      );
    } catch {
      return false;
    }
  }
}

class PrivyReal implements PrivyClient {
  readonly mode = "real" as const;
  async submitDocumentForSigning(): Promise<SubmitDocResult> {
    throw new Error("PRIVY_REAL_NOT_IMPLEMENTED — Phase 2 work");
  }
  async submitPurchaseAgreement(): Promise<SubmitDocResult> {
    throw new Error("PRIVY_REAL_NOT_IMPLEMENTED — Phase 2 work");
  }
  signWebhook(): string {
    throw new Error("PRIVY_REAL_NOT_IMPLEMENTED");
  }
  verifyWebhookSignature(): boolean {
    return false;
  }
}

let _client: PrivyClient | null = null;

export class Privy {
  static client(): PrivyClient {
    if (_client) return _client;
    _client = env.PRIVY_MODE === "real" ? new PrivyReal() : new PrivySimulator();
    return _client;
  }
}
