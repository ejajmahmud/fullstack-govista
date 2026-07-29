import crypto from "crypto";
import type { Types } from "mongoose";
import {
  AuditLog,
  Purchase,
  ServicePackage,
  Subscription,
  SimFlipBill,
  User,
  UserWpa,
  type IPurchase,
  type PaymentMethod,
} from "@/lib/db/models";
import { TEMPLATE_VERSION as PERJANJIAN_TEMPLATE_VERSION } from "@/lib/pdf/AgreementDocxRenderer";
import { env } from "@/lib/env";
import { PpnCalculator } from "@/lib/finance/ppn";
import { Flip, type FlipWebhookPayload } from "@/lib/flip";
import { Privy } from "@/lib/privy";
import { NotificationService } from "./NotificationService";
import { SystemConfigService } from "./SystemConfigService";
import { VoucherService } from "./VoucherService";
import { LocalStorage } from "@/lib/storage/local";
import { computeRenewalEndDate } from "@/lib/subscriptionDates";
import { EmailTemplates, WhatsAppTemplates } from "@/lib/email/templates";
import { formatIDR } from "@/lib/utils";

const VALID_METHODS: ReadonlyArray<PaymentMethod> = ["flip", "manual_transfer"];

const PROOF_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/pdf": "pdf",
};

const PROOF_MAX_BYTES = 5 * 1024 * 1024;

type ProofInput = {
  buffer: Buffer;
  mimeType: string;
  sizeBytes: number;
  originalFilename: string;
};

type Actor = { adminId: Types.ObjectId | string; adminEmail: string };

const PURCHASE_NO_PREFIX = "PUR";

function purchaseNo(): string {
  const d = new Date();
  const ymd =
    String(d.getUTCFullYear()).slice(2) +
    String(d.getUTCMonth() + 1).padStart(2, "0") +
    String(d.getUTCDate()).padStart(2, "0");
  // 6-char base32-ish (no 0/O/1/I look-alikes)
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = crypto.randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i++) suffix += alphabet[bytes[i] % alphabet.length];
  return `${PURCHASE_NO_PREFIX}-${ymd}-${suffix}`;
}

function formatDateID(d: Date): string {
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
}

export class PurchaseService {
  /**
   * Phase 1 of checkout: create purchase + Privy signing doc, return signing URL.
   *
   * Idempotent: if there's already an unsigned `awaiting_signature` (or unpaid
   * `pending`) purchase for the same (userId, packageId), reuse it.
   *
   * Flow:
   *   product → POST /api/purchases/create → Privy sign → webhook → Flip bill → pay
   */
  /** Compose address sub-doc → single line for documents. */
  private static formatUserAddress(addr?: {
    line1?: string;
    line2?: string;
    city?: string;
    province?: string;
    postalCode?: string;
  }): string | null {
    if (!addr) return null;
    const parts = [addr.line1, addr.line2, addr.city, addr.province, addr.postalCode]
      .map((s) => s?.trim())
      .filter(Boolean);
    return parts.length ? parts.join(", ") : null;
  }

  static async create(
    userId: Types.ObjectId | string,
    packageId: string,
    voucherCode?: string,
    renewSubscriptionId?: string
  ): Promise<{
    purchaseId: string;
    purchaseNo: string;
    /** Where to redirect user next — always the unified /pay page. */
    nextUrl: string;
    nextStep: "pay";
  }> {
    const user = await User.findById(userId);
    if (!user) throw new Error("USER_NOT_FOUND");
    if (user.status !== "active") throw new Error("STATUS_NOT_ACTIVE");

    const pkg = await ServicePackage.findOne({ _id: packageId, isActive: true });
    if (!pkg) throw new Error("PACKAGE_NOT_AVAILABLE");

    // Renewal validates the target subscription; a fresh purchase blocks re-subscribe.
    let renewsSubscriptionId: Types.ObjectId | undefined;
    if (renewSubscriptionId) {
      const sub = await Subscription.findById(renewSubscriptionId).select("userId packageId status");
      if (!sub || String(sub.userId) !== String(user._id)) throw new Error("SUBSCRIPTION_NOT_FOUND");
      if (String(sub.packageId) !== String(pkg._id)) throw new Error("RENEW_PACKAGE_MISMATCH");
      if (sub.status === "cancelled") throw new Error("SUBSCRIPTION_CANCELLED");
      renewsSubscriptionId = sub._id as Types.ObjectId;
    } else {
      const activeSub = await Subscription.findOne({
        userId: user._id,
        packageId: pkg._id,
        status: "active",
      }).select("_id");
      if (activeSub) throw new Error("ALREADY_SUBSCRIBED");
    }

    // Idempotency: reuse any unfulfilled purchase shell for the same (user, package).
    // Renewal shells and fresh-purchase shells are kept separate.
    const existing = await Purchase.findOne({
      userId: user._id,
      packageId: pkg._id,
      status: { $in: ["awaiting_signature", "pending", "awaiting_review"] },
      expiresAt: { $gt: new Date() },
      ...(renewsSubscriptionId
        ? { renewsSubscriptionId }
        : { renewsSubscriptionId: { $exists: false } }),
    });
    if (existing) {
      return {
        purchaseId: String(existing._id),
        purchaseNo: existing.purchaseNo,
        nextUrl: `/dashboard/purchases/${String(existing._id)}/pay`,
        nextStep: "pay",
      };
    }

    // Voucher validation (if provided) — re-run server-side regardless of any
    // client-side preview to prevent tampering.
    let voucherSnapshot: {
      voucherId: Types.ObjectId | string;
      code: string;
      pct: number;
      original: number;
      discount: number;
      final: number;
    } | null = null;
    if (voucherCode && voucherCode.trim()) {
      const preview = await VoucherService.preview(voucherCode, String(pkg._id), pkg.price);
      if (!preview.ok) throw new Error(preview.error);
      voucherSnapshot = {
        voucherId: preview.voucherId,
        code: preview.code,
        pct: preview.discountPct,
        original: preview.originalAmount,
        discount: preview.discountAmount,
        final: preview.finalAmount,
      };
    }

    const no = await this.uniquePurchaseNo();
    const ttlHours = 168;
    const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000);
    const paymentMethod = await this.resolveDefaultPaymentMethod();
    const amount = voucherSnapshot ? voucherSnapshot.final : pkg.price;

    let attribution:
      | { agentId?: Types.ObjectId; headCoordinatorId?: Types.ObjectId }
      | undefined;
    if (user.referredBy) {
      const referrer = await User.findById(user.referredBy).select("role headCoordinatorId");
      if (referrer) {
        if (referrer.role === "agent") {
          attribution = {
            agentId: referrer._id,
            headCoordinatorId: referrer.headCoordinatorId ?? undefined,
          };
        } else if (referrer.role === "head_coordinator") {
          attribution = { headCoordinatorId: referrer._id };
        }
      }
    }

    const ppnPct = (await SystemConfigService.get<number>("tax.ppn_pct")) ?? 11;
    const { ppnAmount, nettAmount } = PpnCalculator.backOut(amount, ppnPct);

    // Just a shell — TTD + method picker happen on /pay page. Privy doc is
    // only created when the user clicks "Tanda tangani sekarang", and Flip
    // bill is only created when they click "Bayar via VA/QRIS".
    const purchase = await Purchase.create({
      purchaseNo: no,
      userId: user._id,
      packageId: pkg._id,
      packageSnapshot: {
        name: pkg.name,
        type: pkg.type,
        price: pkg.price,
        durationDays: pkg.durationDays,
      },
      amount,
      originalAmount: voucherSnapshot ? voucherSnapshot.original : undefined,
      voucherId: voucherSnapshot ? voucherSnapshot.voucherId : undefined,
      voucherCode: voucherSnapshot ? voucherSnapshot.code : undefined,
      discountPct: voucherSnapshot ? voucherSnapshot.pct : undefined,
      discountAmount: voucherSnapshot ? voucherSnapshot.discount : undefined,
      attribution,
      renewsSubscriptionId,
      taxes: { ppnPct, ppnAmount, nettAmount },
      status: "awaiting_signature",
      paymentMethod,
      flip: { mode: env.FLIP_MODE === "real" ? "real" : "simulator" },
      expiresAt,
    });

    if (voucherSnapshot) {
      // Best-effort claim counter; financial accuracy comes from the
      // sum(purchase.discountAmount where status=paid) aggregate.
      await VoucherService.incrementUsage(voucherSnapshot.voucherId).catch(() => undefined);
    }

    return {
      purchaseId: String(purchase._id),
      purchaseNo: purchase.purchaseNo,
      nextUrl: `/dashboard/purchases/${String(purchase._id)}/pay`,
      nextStep: "pay",
    };
  }

  /**
   * User clicks "Tanda tangani sekarang" on /pay page. Creates a Privy doc
   * (idempotent — reuses existing if any) and returns the signing URL.
   */
  static async requestSigning(
    userId: Types.ObjectId | string,
    purchaseId: Types.ObjectId | string
  ): Promise<{ signingUrl: string }> {
    const purchase = await Purchase.findById(purchaseId);
    if (!purchase) throw new Error("PURCHASE_NOT_FOUND");
    if (String(purchase.userId) !== String(userId)) throw new Error("FORBIDDEN");
    if (purchase.status !== "awaiting_signature") {
      // Already signed; surface the existing signing URL if any
      if (purchase.agreementSigningUrl) {
        return { signingUrl: purchase.agreementSigningUrl };
      }
      throw new Error("ALREADY_SIGNED");
    }
    if (purchase.agreementSigningUrl) {
      return { signingUrl: purchase.agreementSigningUrl };
    }

    const user = await User.findById(purchase.userId);
    if (!user) throw new Error("USER_NOT_FOUND");

    // Resolve WPA (Penanggung Jawab) untuk paket — fallback ke Admin Govista kalau missing
    const pkg = await ServicePackage.findById(purchase.packageId)
      .select("responsiblePersonId nomenclature")
      .lean();
    if (!pkg) throw new Error("PACKAGE_NOT_FOUND");
    const wpa = pkg.responsiblePersonId
      ? await UserWpa.findById(pkg.responsiblePersonId).lean()
      : null;

    const privy = Privy.client();
    const submitted = await privy.submitPurchaseAgreement({
      perjanjian: {
        purchase: {
          purchaseNo: purchase.purchaseNo,
          paidAt: purchase.paidAt ?? null,
          createdAt: purchase.createdAt,
        },
        package: {
          name: purchase.packageSnapshot.name,
          nomenclature: pkg.nomenclature ?? "000",
          durationDays: purchase.packageSnapshot.durationDays,
        },
        wpa: {
          name: wpa?.name ?? "Wakil Penasihat Berjangka",
          licenseNumber: wpa?.licenseNumber ?? "—",
          address: wpa?.address ?? null,
        },
        klien: {
          fullName: user.fullName,
          occupation: user.occupation ?? null,
          ktpAddress: this.formatUserAddress(user.address),
        },
      },
      signer: { email: user.email, name: user.fullName },
      documentVersion: PERJANJIAN_TEMPLATE_VERSION,
      callbackUrl: `${env.NEXTAUTH_URL}/api/webhooks/privy`,
      ttlHours: 168,
      purchaseId: String(purchase._id),
      userId: String(user._id),
    });

    const signingUrl = submitted.signerUrls[0]?.url ?? submitted.signingUrl;
    purchase.agreementDocId = submitted.docId;
    purchase.agreementVersion = PERJANJIAN_TEMPLATE_VERSION;
    purchase.agreementSigningUrl = signingUrl;
    await purchase.save();

    return { signingUrl };
  }

  /**
   * User picks payment method on /pay page. Allowed only while the purchase
   * is in a method-mutable state — no Flip bill yet and no proof uploaded.
   */
  static async setPaymentMethod(
    userId: Types.ObjectId | string,
    purchaseId: Types.ObjectId | string,
    method: PaymentMethod
  ): Promise<{ paymentMethod: PaymentMethod }> {
    if (!(VALID_METHODS as readonly string[]).includes(method)) {
      throw new Error("INVALID_METHOD");
    }
    const purchase = await Purchase.findById(purchaseId);
    if (!purchase) throw new Error("PURCHASE_NOT_FOUND");
    if (String(purchase.userId) !== String(userId)) throw new Error("FORBIDDEN");
    if (!this.isMethodMutable(purchase)) throw new Error("METHOD_LOCKED");

    purchase.paymentMethod = method;
    await purchase.save();
    return { paymentMethod: method };
  }

  /**
   * User clicks "Bayar via VA/QRIS" — generate the Flip bill on demand.
   * Requires signed agreement + method=flip + status=pending + no bill yet.
   */
  static async generateFlipBill(
    userId: Types.ObjectId | string,
    purchaseId: Types.ObjectId | string
  ): Promise<{ paymentUrl: string }> {
    const purchase = await Purchase.findById(purchaseId);
    if (!purchase) throw new Error("PURCHASE_NOT_FOUND");
    if (String(purchase.userId) !== String(userId)) throw new Error("FORBIDDEN");
    if (purchase.paymentMethod !== "flip") throw new Error("NOT_FLIP_METHOD");
    if (!purchase.agreementSignedAt) throw new Error("NOT_SIGNED");
    if (purchase.status !== "pending") throw new Error("PURCHASE_NOT_PENDING");

    if (purchase.flip.billId && purchase.flip.paymentUrl) {
      return { paymentUrl: purchase.flip.paymentUrl };
    }

    const flip = Flip.client();
    const bill = await flip.createBill({
      amount: purchase.amount,
      externalId: purchase.purchaseNo,
      callbackUrl: `${env.NEXTAUTH_URL}/api/webhooks/flip`,
      successRedirect: `${env.NEXTAUTH_URL}/dashboard/purchases?success=1`,
    });
    purchase.flip.mode = bill.mode;
    purchase.flip.billId = bill.billId;
    purchase.flip.paymentUrl = bill.paymentUrl;
    if (bill.expiresAt) purchase.expiresAt = bill.expiresAt;
    await purchase.save();

    return { paymentUrl: bill.paymentUrl };
  }

  /** Method can still be changed when no Flip bill exists AND no proof yet. */
  private static isMethodMutable(purchase: import("mongoose").HydratedDocument<IPurchase>): boolean {
    if (purchase.status !== "awaiting_signature" && purchase.status !== "pending") return false;
    if (purchase.flip.billId || purchase.flip.paymentUrl) return false;
    if (purchase.manualTransfer?.proofKey) return false;
    return true;
  }

  /**
   * Invoked when Privy webhook reports the agreement signed. Just marks the
   * purchase as signed + flips status to `pending`. The user picks method and
   * triggers the payment action (Flip bill or manual upload) from /pay page.
   * Idempotent.
   */
  static async completeSignature(
    docId: string
  ): Promise<{ purchaseId: string; paymentUrl: string | null } | null> {
    const purchase = await Purchase.findOne({ agreementDocId: docId });
    if (!purchase) return null;

    if (purchase.status !== "awaiting_signature" && purchase.status !== "pending") {
      return null;
    }

    if (!purchase.agreementSignedAt) {
      purchase.agreementSignedAt = new Date();
    }
    purchase.status = "pending";
    await purchase.save();

    return {
      purchaseId: String(purchase._id),
      paymentUrl: null,
    };
  }

  /** Reads `payment.default_method` from SystemConfig, falls back to manual_transfer. */
  static async resolveDefaultPaymentMethod(): Promise<PaymentMethod> {
    const v = await SystemConfigService.get<string>("payment.default_method");
    if (typeof v === "string" && (VALID_METHODS as readonly string[]).includes(v)) {
      return v as PaymentMethod;
    }
    return "manual_transfer";
  }

  /**
   * Webhook handler logic — split out from API route so it can be unit-tested.
   * Idempotent on terminal states.
   */
  static async fulfillFromWebhook(payload: FlipWebhookPayload): Promise<{
    handled: boolean;
    state: "paid" | "failed" | "expired" | "noop";
  }> {
    const billId = payload.bill_link_id || payload.id;
    const purchase = await Purchase.findOne({ "flip.billId": billId });
    if (!purchase) {
      return { handled: false, state: "noop" };
    }

    // Already in terminal state → idempotent ack
    if (purchase.status !== "pending") {
      return { handled: false, state: "noop" };
    }

    if (payload.status === "SUCCESSFUL") {
      return this.markPaid(purchase, payload);
    }
    if (payload.status === "FAILED") {
      purchase.status = "failed";
      await purchase.save();
      return { handled: true, state: "failed" };
    }
    if (payload.status === "EXPIRED") {
      purchase.status = "expired";
      await purchase.save();
      return { handled: true, state: "expired" };
    }
    return { handled: false, state: "noop" };
  }

  private static async markPaid(
    purchase: import("mongoose").HydratedDocument<IPurchase>,
    payload: FlipWebhookPayload
  ): Promise<{ handled: boolean; state: "paid" }> {
    const now = new Date();
    purchase.status = "paid";
    purchase.paidAt = payload.paid_at ? new Date(payload.paid_at) : now;
    if (payload.payment_method) purchase.flip.paymentMethod = payload.payment_method;
    if (payload.bank_code) purchase.flip.bankCode = payload.bank_code;
    await purchase.save();
    await this.fulfillPaidPurchase(purchase);
    return { handled: true, state: "paid" };
  }

  /**
   * Shared post-paid fulfillment: create subscription, send notifications,
   * run commission hook. Idempotent — safe to call after admin approval too.
   */
  private static async fulfillPaidPurchase(
    purchase: import("mongoose").HydratedDocument<IPurchase>
  ): Promise<void> {

    const startDate = purchase.paidAt!;
    const durationMs = purchase.packageSnapshot.durationDays * 86400_000;
    const isRenewal = Boolean(purchase.renewsSubscriptionId);
    let endDate: Date;

    if (isRenewal) {
      // Renewal: extend the existing subscription's endDate (stack onto the later
      // of endDate or now). Applied exactly once via the renewalApplied guard.
      const target = await Subscription.findById(purchase.renewsSubscriptionId);
      if (target) {
        if (!purchase.renewalApplied) {
          target.endDate = computeRenewalEndDate(target.endDate, startDate, purchase.packageSnapshot.durationDays);
          target.status = "active";
          await target.save();
          purchase.renewalApplied = true;
          await purchase.save();
        }
        endDate = target.endDate;
      } else {
        // Target subscription vanished — fall back to a fresh subscription.
        endDate = new Date(startDate.getTime() + durationMs);
        const existing = await Subscription.findOne({ purchaseId: purchase._id });
        if (!existing) {
          await Subscription.create({
            userId: purchase.userId,
            packageId: purchase.packageId,
            purchaseId: purchase._id,
            status: "active",
            startDate,
            endDate,
          });
        }
      }
    } else {
      // Fresh subscription (idempotent on purchaseId because of unique index).
      endDate = new Date(startDate.getTime() + durationMs);
      const sub = await Subscription.findOne({ purchaseId: purchase._id });
      if (!sub) {
        await Subscription.create({
          userId: purchase.userId,
          packageId: purchase.packageId,
          purchaseId: purchase._id,
          status: "active",
          startDate,
          endDate,
        });
      } else {
        endDate = sub.endDate;
      }
    }

    // Notifications (best-effort)
    const user = await User.findById(purchase.userId);
    if (user) {
      const dashboardUrl = `${env.NEXTAUTH_URL}/dashboard/subscriptions`;
      const tpl = EmailTemplates.purchasePaid({
        fullName: user.fullName,
        purchaseNo: purchase.purchaseNo,
        packageName: purchase.packageSnapshot.name,
        amountFormatted: formatIDR(purchase.amount),
        startDate: formatDateID(startDate),
        endDate: formatDateID(endDate),
        dashboardUrl,
      });
      try {
        await NotificationService.sendEmail({
          userId: user._id,
          topic: "purchase_paid",
          to: user.email,
          subject: tpl.subject,
          html: tpl.html,
          text: tpl.text,
        });
      } catch (e) {
        console.error("[purchase] email failed:", (e as Error).message);
      }
      await NotificationService.sendWhatsApp({
        userId: user._id,
        topic: "purchase_paid",
        to: user.phone,
        message: WhatsAppTemplates.purchasePaid(
          user.fullName,
          purchase.purchaseNo,
          purchase.packageSnapshot.name,
          formatIDR(purchase.amount),
          formatDateID(endDate),
          dashboardUrl
        ),
      });
      await NotificationService.sendInApp({
        userId: user._id,
        type: "purchase_paid",
        tone: "success",
        title: isRenewal
          ? `Perpanjangan ${purchase.packageSnapshot.name} berhasil`
          : `Pembayaran ${purchase.packageSnapshot.name} berhasil`,
        body: isRenewal
          ? `${purchase.purchaseNo} (${formatIDR(purchase.amount)}) lunas. Langganan diperpanjang sampai ${formatDateID(endDate)}.`
          : `${purchase.purchaseNo} (${formatIDR(purchase.amount)}) lunas. Langganan aktif sampai ${formatDateID(endDate)}.`,
        link: "/dashboard/subscriptions",
      });
    }

    try {
      const { CommissionService } = await import("./CommissionService");
      await CommissionService.createFromPurchase(purchase._id);
    } catch (e) {
      console.error("[purchase] commission hook failed:", (e as Error).message);
    }
  }

  /**
   * User uploads proof of bank transfer. Status must be `pending` and method
   * must be `manual_transfer`. On success, status flips to `awaiting_review`.
   */
  static async submitProof(
    userId: Types.ObjectId | string,
    purchaseId: Types.ObjectId | string,
    file: ProofInput
  ): Promise<{ purchaseId: string; status: "awaiting_review" }> {
    if (file.sizeBytes > PROOF_MAX_BYTES) throw new Error("PROOF_TOO_LARGE");
    const ext = PROOF_MIME_EXT[file.mimeType];
    if (!ext) throw new Error("PROOF_MIME_NOT_ALLOWED");

    const purchase = await Purchase.findById(purchaseId);
    if (!purchase) throw new Error("PURCHASE_NOT_FOUND");
    if (String(purchase.userId) !== String(userId)) throw new Error("FORBIDDEN");
    if (purchase.paymentMethod !== "manual_transfer") throw new Error("NOT_MANUAL_TRANSFER");
    if (!purchase.agreementSignedAt) throw new Error("NOT_SIGNED");
    if (purchase.status !== "pending" && purchase.status !== "awaiting_review") {
      throw new Error("PURCHASE_NOT_PENDING");
    }

    // Replace prior proof if any
    if (purchase.manualTransfer?.proofKey) {
      try {
        await LocalStorage.delete(purchase.manualTransfer.proofKey);
      } catch {
        // ignore
      }
    }

    const uuid = crypto.randomBytes(12).toString("hex");
    const fileKey = `purchase_proof/${String(purchase._id)}/${uuid}.${ext}`;
    await LocalStorage.save(fileKey, file.buffer);

    purchase.manualTransfer = {
      ...(purchase.manualTransfer ?? {}),
      proofKey: fileKey,
      proofMime: file.mimeType,
      proofUploadedAt: new Date(),
      // Clear any prior review state if user re-uploaded after rejection? Only
      // applicable while still in pending — we don't allow re-upload after
      // approve/reject (status check above).
      reviewedAt: undefined,
      reviewedBy: undefined,
      rejectionReason: undefined,
    };
    purchase.status = "awaiting_review";
    await purchase.save();

    // Best-effort confirmation to user
    try {
      const user = await User.findById(purchase.userId);
      if (user) {
        const dashboardUrl = `${env.NEXTAUTH_URL}/dashboard/purchases`;
        const tpl = EmailTemplates.purchaseProofReceived({
          fullName: user.fullName,
          purchaseNo: purchase.purchaseNo,
          packageName: purchase.packageSnapshot.name,
          amountFormatted: formatIDR(purchase.amount),
          dashboardUrl,
        });
        await NotificationService.sendEmail({
          userId: user._id,
          topic: "purchase_proof_received",
          to: user.email,
          subject: tpl.subject,
          html: tpl.html,
          text: tpl.text,
        }).catch(() => undefined);
        await NotificationService.sendWhatsApp({
          userId: user._id,
          topic: "purchase_proof_received",
          to: user.phone,
          message: WhatsAppTemplates.purchaseProofReceived(
            user.fullName,
            purchase.purchaseNo,
            purchase.packageSnapshot.name,
            dashboardUrl
          ),
        }).catch(() => undefined);
        await NotificationService.sendInApp({
          userId: user._id,
          type: "purchase_proof_received",
          tone: "info",
          title: "Bukti pembayaran diterima",
          body: `${purchase.purchaseNo} sedang diverifikasi admin (max 1×24 jam kerja).`,
          link: "/dashboard/purchases",
        });
      }
    } catch (e) {
      console.error("[purchase] proof received notif failed:", (e as Error).message);
    }

    return { purchaseId: String(purchase._id), status: "awaiting_review" };
  }

  /**
   * Admin approves a manual transfer purchase. Mirrors the Flip success path:
   * sets paid + paidAt, creates Subscription, fires notifications + commission.
   */
  static async approveManual(
    actor: Actor,
    purchaseId: Types.ObjectId | string
  ): Promise<{ purchaseId: string; subscriptionId: string }> {
    const purchase = await Purchase.findById(purchaseId);
    if (!purchase) throw new Error("PURCHASE_NOT_FOUND");
    if (purchase.paymentMethod !== "manual_transfer") throw new Error("NOT_MANUAL_TRANSFER");
    if (purchase.status === "paid") {
      const existing = await Subscription.findOne({ purchaseId: purchase._id }).select("_id");
      return {
        purchaseId: String(purchase._id),
        subscriptionId: existing ? String(existing._id) : "",
      };
    }
    if (purchase.status !== "awaiting_review") {
      throw new Error("NOT_AWAITING_REVIEW");
    }

    purchase.status = "paid";
    purchase.paidAt = new Date();
    purchase.manualTransfer = {
      ...(purchase.manualTransfer ?? {}),
      reviewedAt: new Date(),
      reviewedBy: actor.adminId as Types.ObjectId,
      rejectionReason: undefined,
    };
    await purchase.save();

    await AuditLog.create({
      actorId: actor.adminId,
      actorEmail: actor.adminEmail,
      action: "purchase.approve_manual",
      targetUserId: purchase.userId,
      metadata: {
        purchaseId: String(purchase._id),
        purchaseNo: purchase.purchaseNo,
        amount: purchase.amount,
      },
    });

    await this.fulfillPaidPurchase(purchase);

    const sub = await Subscription.findOne({ purchaseId: purchase._id }).select("_id");
    return {
      purchaseId: String(purchase._id),
      subscriptionId: sub ? String(sub._id) : "",
    };
  }

  /**
   * Admin rejects a manual transfer purchase. Sets status=failed with reason.
   * Notifies user via in-app + email + WA.
   */
  static async rejectManual(
    actor: Actor,
    purchaseId: Types.ObjectId | string,
    reason: string
  ): Promise<{ purchaseId: string }> {
    const purchase = await Purchase.findById(purchaseId);
    if (!purchase) throw new Error("PURCHASE_NOT_FOUND");
    if (purchase.paymentMethod !== "manual_transfer") throw new Error("NOT_MANUAL_TRANSFER");
    if (purchase.status !== "awaiting_review") throw new Error("NOT_AWAITING_REVIEW");
    const trimmed = reason.trim();
    if (trimmed.length < 5) throw new Error("REASON_TOO_SHORT");

    purchase.status = "failed";
    purchase.manualTransfer = {
      ...(purchase.manualTransfer ?? {}),
      reviewedAt: new Date(),
      reviewedBy: actor.adminId as Types.ObjectId,
      rejectionReason: trimmed,
    };
    await purchase.save();

    await AuditLog.create({
      actorId: actor.adminId,
      actorEmail: actor.adminEmail,
      action: "purchase.reject_manual",
      targetUserId: purchase.userId,
      metadata: {
        purchaseId: String(purchase._id),
        purchaseNo: purchase.purchaseNo,
        reason: trimmed,
      },
    });

    // Notify user (best-effort)
    const user = await User.findById(purchase.userId);
    if (user) {
      const retryUrl = `${env.NEXTAUTH_URL}/dashboard/purchases`;
      const tpl = EmailTemplates.purchaseManualRejected({
        fullName: user.fullName,
        purchaseNo: purchase.purchaseNo,
        packageName: purchase.packageSnapshot.name,
        amountFormatted: formatIDR(purchase.amount),
        reason: trimmed,
        retryUrl,
      });
      try {
        await NotificationService.sendEmail({
          userId: user._id,
          topic: "purchase_manual_rejected",
          to: user.email,
          subject: tpl.subject,
          html: tpl.html,
          text: tpl.text,
        });
      } catch (e) {
        console.error("[purchase] email failed:", (e as Error).message);
      }
      await NotificationService.sendWhatsApp({
        userId: user._id,
        topic: "purchase_manual_rejected",
        to: user.phone,
        message: WhatsAppTemplates.purchaseManualRejected(
          user.fullName,
          purchase.purchaseNo,
          trimmed,
          retryUrl
        ),
      });
      await NotificationService.sendInApp({
        userId: user._id,
        type: "purchase_failed",
        tone: "error",
        title: `Bukti pembayaran ${purchase.purchaseNo} ditolak`,
        body: trimmed,
        link: "/dashboard/purchases",
      });
    }

    return { purchaseId: String(purchase._id) };
  }

  /**
   * Sweep expired pending purchases. Phase 1: invoked manually or by cron.
   * Includes both `awaiting_signature` (signing TTL elapsed) and `pending`
   * (payment TTL elapsed) purchases.
   */
  static async sweepExpired(): Promise<number> {
    const result = await Purchase.updateMany(
      {
        status: { $in: ["awaiting_signature", "pending"] },
        expiresAt: { $lt: new Date() },
      },
      { $set: { status: "expired" } }
    );
    await SimFlipBill.updateMany(
      { status: "pending", expiresAt: { $lt: new Date() } },
      { $set: { status: "expired" } }
    );
    return result.modifiedCount;
  }

  private static async uniquePurchaseNo(): Promise<string> {
    for (let i = 0; i < 5; i++) {
      const candidate = purchaseNo();
      const dup = await Purchase.exists({ purchaseNo: candidate });
      if (!dup) return candidate;
    }
    throw new Error("PURCHASE_NO_GENERATION_FAILED");
  }
}
