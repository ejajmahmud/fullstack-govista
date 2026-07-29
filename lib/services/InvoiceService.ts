import crypto from "crypto";
import path from "path";
import type { Types } from "mongoose";
import {
  Invoice,
  TradingReport,
  User,
  type IInvoice,
  type IInvoiceLineItem,
  type ITradingReportRow,
  type InvoiceDoc,
} from "@/lib/db/models";
import { SystemConfigService } from "./SystemConfigService";
import { Flip } from "@/lib/flip";
import { env } from "@/lib/env";
import { LocalStorage } from "@/lib/storage/local";
import { InvoicePdfRenderer } from "@/lib/pdf/InvoicePdfRenderer";
import { NotificationService } from "./NotificationService";
import { EmailTemplates, WhatsAppTemplates } from "@/lib/email/templates";
import { formatIDR } from "@/lib/utils";

const KEY_PERFORMANCE_FEE_PCT = "perf_fee.base_pct"; // default 30
const KEY_PERFORMANCE_FEE_ADDENDUM_PCT = "perf_fee.addendum_pct"; // default 50 (above 100% profit threshold)
const KEY_PPN = "tax.ppn_pct"; // default 11
const KEY_PPH = "tax.pph_final_pct"; // default 2
const KEY_PAYMENT_WINDOW = "invoice.payment_window_hours"; // default 24

const DEFAULTS = {
  basePct: 30,
  addendumPct: 50,
  ppnPct: 11,
  pphPct: 2,
  paymentWindowHours: 24,
} as const;

function invoiceNo(): string {
  const d = new Date();
  const ymd =
    String(d.getUTCFullYear()).slice(2) +
    String(d.getUTCMonth() + 1).padStart(2, "0") +
    String(d.getUTCDate()).padStart(2, "0");
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = crypto.randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i++) suffix += alphabet[bytes[i] % alphabet.length];
  return `INV-${ymd}-${suffix}`;
}

function formatDateID(d: Date): string {
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
}

export class InvoiceService {
  /**
   * Performance fee calculation:
   * - Base: 30% × profit (where profit = max(0, balance - HWM))
   * - Addendum: +50% × (profit_above_100pct), where 100pct is HWM
   * - Net result is the gross fee (subject to taxes when invoice is generated)
   *
   * All pct values come from SystemConfig (admin-tunable).
   */
  static async calculatePerformanceFee(row: {
    balance: number;
    highWatermark: number;
  }): Promise<{
    basePct: number;
    addendumPct: number;
    profit: number;
    excess100pct: number;
    baseFee: number;
    addendumFee: number;
    grossFee: number;
  }> {
    const basePct = (await SystemConfigService.get<number>(KEY_PERFORMANCE_FEE_PCT)) ?? DEFAULTS.basePct;
    const addendumPct = (await SystemConfigService.get<number>(KEY_PERFORMANCE_FEE_ADDENDUM_PCT)) ?? DEFAULTS.addendumPct;

    const profit = Math.max(0, row.balance - row.highWatermark);
    // "above 100% profit" = profit exceeding the high watermark itself
    const excess100pct = Math.max(0, profit - row.highWatermark);
    const baseFee = Math.round((profit * basePct) / 100);
    const addendumFee = Math.round((excess100pct * addendumPct) / 100);
    const grossFee = baseFee + addendumFee;

    return { basePct, addendumPct, profit, excess100pct, baseFee, addendumFee, grossFee };
  }

  /** Compute taxes for a given pre-tax amount. */
  static async calculateTaxes(subtotal: number) {
    const ppnPct = (await SystemConfigService.get<number>(KEY_PPN)) ?? DEFAULTS.ppnPct;
    const pphPct = (await SystemConfigService.get<number>(KEY_PPH)) ?? DEFAULTS.pphPct;

    const ppnAmount = Math.round((subtotal * ppnPct) / 100);
    const pphAmount = Math.round((subtotal * pphPct) / 100);
    const total = subtotal + ppnAmount - pphAmount; // PPh dipotong, PPN ditambah

    return { ppnPct, ppnAmount, pphPct, pphAmount, total };
  }

  /**
   * Generate draft invoices for all matched rows in a trading report.
   * Skips rows where userId is not yet matched, or profit ≤ 0.
   * Returns list of created invoice IDs.
   */
  static async generateFromReport(reportId: string): Promise<{ created: string[]; skipped: number }> {
    const report = await TradingReport.findById(reportId);
    if (!report) throw new Error("REPORT_NOT_FOUND");

    const created: string[] = [];
    let skipped = 0;

    for (const row of report.rows) {
      if (!row.userId) {
        skipped++;
        continue;
      }
      if (row.profit <= 0) {
        skipped++;
        continue;
      }
      // Skip if invoice already exists for this user+report
      const existing = await Invoice.findOne({ userId: row.userId, reportId: report._id });
      if (existing) {
        skipped++;
        continue;
      }

      const fee = await this.calculatePerformanceFee(row);
      if (fee.grossFee <= 0) {
        skipped++;
        continue;
      }

      const lineItems: IInvoiceLineItem[] = [
        {
          description: `Performance fee (${fee.basePct}%) — ${formatIDR(fee.profit)} profit`,
          amount: fee.baseFee,
        },
      ];
      if (fee.addendumFee > 0) {
        lineItems.push({
          description: `Addendum (${fee.addendumPct}%) — ${formatIDR(fee.excess100pct)} above 100%`,
          amount: fee.addendumFee,
        });
      }

      const subtotal = lineItems.reduce((s, li) => s + li.amount, 0);
      const taxes = await this.calculateTaxes(subtotal);

      const invoice = await Invoice.create({
        invoiceNo: await this.uniqueInvoiceNo(),
        userId: row.userId,
        reportId: report._id,
        tradingAccountNumber: row.accountNumber,
        periodStart: report.periodStart,
        periodEnd: report.periodEnd,
        lineItems,
        subtotal,
        taxes: {
          ppnPct: taxes.ppnPct,
          ppnAmount: taxes.ppnAmount,
          pphPct: taxes.pphPct,
          pphAmount: taxes.pphAmount,
        },
        total: taxes.total,
        status: "draft",
      });
      created.push(String(invoice._id));
    }

    if (created.length > 0) {
      report.status = "applied";
      await report.save();
    }

    return { created, skipped };
  }

  static async submitForApproval(invoiceId: string): Promise<void> {
    const inv = await Invoice.findById(invoiceId);
    if (!inv) throw new Error("INVOICE_NOT_FOUND");
    if (inv.status !== "draft") throw new Error(`STATUS_NOT_DRAFT:${inv.status}`);
    inv.status = "pending_approval";
    await inv.save();
  }

  static async approve(invoiceId: string, adminId: Types.ObjectId | string): Promise<void> {
    const inv = await Invoice.findById(invoiceId);
    if (!inv) throw new Error("INVOICE_NOT_FOUND");
    if (inv.status !== "pending_approval" && inv.status !== "draft") {
      throw new Error(`STATUS_NOT_APPROVABLE:${inv.status}`);
    }
    inv.status = "approved";
    inv.approvedBy = adminId as Types.ObjectId;
    inv.approvedAt = new Date();
    await inv.save();
  }

  /**
   * Send approved invoice to user.
   * - Render PDF, save to storage/invoices/<invoiceNo>.pdf
   * - Create Flip VA bill
   * - Email + WA notification with payment URL + due date
   */
  static async send(invoiceId: string): Promise<{ paymentUrl: string }> {
    const inv = await Invoice.findById(invoiceId);
    if (!inv) throw new Error("INVOICE_NOT_FOUND");
    if (inv.status !== "approved") throw new Error(`STATUS_NOT_APPROVED:${inv.status}`);

    const user = await User.findById(inv.userId);
    if (!user) throw new Error("USER_NOT_FOUND");

    // Render PDF
    const pdfBytes = await InvoicePdfRenderer.render({
      invoiceNo: inv.invoiceNo,
      issuedAt: new Date(inv.approvedAt ?? inv.createdAt).toISOString(),
      periodStart: inv.periodStart.toISOString(),
      periodEnd: inv.periodEnd.toISOString(),
      billTo: {
        name: user.fullName,
        email: user.email,
        address:
          [
            user.address?.line1,
            user.address?.city,
            user.address?.province,
            user.address?.postalCode,
          ]
            .filter(Boolean)
            .join(", ") || undefined,
        npwp: user.npwp,
        accountNumber: inv.tradingAccountNumber,
      },
      lineItems: inv.lineItems.map((li) => ({ description: li.description, amount: li.amount })),
      subtotal: inv.subtotal,
      taxes: {
        ppnPct: inv.taxes.ppnPct,
        ppnAmount: inv.taxes.ppnAmount,
        pphPct: inv.taxes.pphPct,
        pphAmount: inv.taxes.pphAmount,
      },
      total: inv.total,
    });

    const pdfFileKey = path.posix.join("invoices", `${inv.invoiceNo}.pdf`);
    await LocalStorage.save(pdfFileKey, Buffer.from(pdfBytes));
    inv.pdfFileKey = pdfFileKey;

    // Create Flip VA bill
    const windowHours = (await SystemConfigService.get<number>(KEY_PAYMENT_WINDOW)) ?? DEFAULTS.paymentWindowHours;
    const flip = Flip.client();
    const bill = await flip.createBill({
      amount: inv.total,
      externalId: inv.invoiceNo, // INV- prefix; webhook handler uses this to dispatch
      callbackUrl: `${env.NEXTAUTH_URL}/api/webhooks/flip`,
      successRedirect: `${env.NEXTAUTH_URL}/dashboard/invoices/${inv._id}`,
      paymentWindowHours: windowHours,
    });

    inv.flip = {
      mode: bill.mode,
      billId: bill.billId,
      paymentUrl: bill.paymentUrl,
    };
    inv.dueDate = new Date(Date.now() + windowHours * 3600 * 1000);
    inv.status = "sent";
    inv.sentAt = new Date();
    await inv.save();

    // Notify
    const dashboardUrl = `${env.NEXTAUTH_URL}/dashboard/invoices/${inv._id}`;
    const tpl = EmailTemplates.invoiceSent({
      fullName: user.fullName,
      invoiceNo: inv.invoiceNo,
      amountFormatted: formatIDR(inv.total),
      dueDate: formatDateID(inv.dueDate),
      paymentUrl: bill.paymentUrl,
      dashboardUrl,
    });
    try {
      await NotificationService.sendEmail({
        userId: user._id,
        topic: "invoice_sent",
        to: user.email,
        subject: tpl.subject,
        html: tpl.html,
        text: tpl.text,
      });
    } catch (e) {
      console.error("[invoice] email send failed:", (e as Error).message);
    }
    await NotificationService.sendWhatsApp({
      userId: user._id,
      topic: "invoice_sent",
      to: user.phone,
      message: WhatsAppTemplates.invoiceSent(
        user.fullName,
        inv.invoiceNo,
        formatIDR(inv.total),
        formatDateID(inv.dueDate),
        bill.paymentUrl
      ),
    });
    await NotificationService.sendInApp({
      userId: user._id,
      type: "invoice_sent",
      tone: "warning",
      title: `Invoice ${inv.invoiceNo} — ${formatIDR(inv.total)}`,
      body: `Jatuh tempo ${formatDateID(inv.dueDate)}. Bayar via Flip VA.`,
      link: `/dashboard/invoices/${inv._id}`,
    });

    return { paymentUrl: bill.paymentUrl };
  }

  static async cancel(invoiceId: string, reason: string): Promise<void> {
    const inv = await Invoice.findById(invoiceId);
    if (!inv) throw new Error("INVOICE_NOT_FOUND");
    if (inv.status === "paid") throw new Error("ALREADY_PAID");

    inv.status = "cancelled";
    inv.cancelReason = reason;
    await inv.save();
  }

  /**
   * Webhook fulfillment for invoice payments.
   * Dispatched from `/api/webhooks/flip` based on externalId prefix `INV-`.
   * Idempotent on terminal state.
   */
  static async fulfillFromWebhook(payload: {
    bill_link_id: string;
    status: "SUCCESSFUL" | "FAILED" | "EXPIRED";
    paid_at?: string;
    payment_method?: "va" | "qris";
  }): Promise<{ handled: boolean; state: string }> {
    const inv = await Invoice.findOne({ "flip.billId": payload.bill_link_id });
    if (!inv) return { handled: false, state: "noop" };

    // Idempotent on terminal status
    if (inv.status !== "sent") return { handled: false, state: "noop" };

    if (payload.status === "SUCCESSFUL") {
      inv.status = "paid";
      inv.paidAt = payload.paid_at ? new Date(payload.paid_at) : new Date();
      if (payload.payment_method && inv.flip) inv.flip.paymentMethod = payload.payment_method;
      await inv.save();

      // Notify paid
      const user = await User.findById(inv.userId);
      if (user) {
        const dashboardUrl = `${env.NEXTAUTH_URL}/dashboard/invoices/${inv._id}`;
        const tpl = EmailTemplates.invoicePaid({
          fullName: user.fullName,
          invoiceNo: inv.invoiceNo,
          amountFormatted: formatIDR(inv.total),
          paidAt: formatDateID(inv.paidAt!),
          dashboardUrl,
        });
        try {
          await NotificationService.sendEmail({
            userId: user._id,
            topic: "invoice_paid",
            to: user.email,
            subject: tpl.subject,
            html: tpl.html,
            text: tpl.text,
          });
        } catch (e) {
          console.error("[invoice paid] email failed:", (e as Error).message);
        }
        await NotificationService.sendWhatsApp({
          userId: user._id,
          topic: "invoice_paid",
          to: user.phone,
          message: WhatsAppTemplates.invoicePaid(
            user.fullName,
            inv.invoiceNo,
            formatIDR(inv.total)
          ),
        });
        await NotificationService.sendInApp({
          userId: user._id,
          type: "invoice_paid",
          tone: "success",
          title: `Invoice ${inv.invoiceNo} lunas`,
          body: `Pembayaran ${formatIDR(inv.total)} telah kami terima.`,
          link: `/dashboard/invoices/${inv._id}`,
        });
      }
      return { handled: true, state: "paid" };
    }

    if (payload.status === "EXPIRED") {
      inv.status = "expired";
      await inv.save();
      await NotificationService.sendInApp({
        userId: inv.userId,
        type: "invoice_expired",
        tone: "warning",
        title: `Invoice ${inv.invoiceNo} kadaluarsa`,
        body: "Hubungi admin untuk menerbitkan ulang.",
        link: `/dashboard/invoices/${inv._id}`,
      });
      return { handled: true, state: "expired" };
    }
    if (payload.status === "FAILED") {
      // Don't mark invoice cancelled on failed payment — user can retry
      return { handled: true, state: "failed" };
    }
    return { handled: false, state: "noop" };
  }

  static async listForUser(userId: Types.ObjectId | string) {
    return Invoice.find({ userId, status: { $ne: "draft" } })
      .sort({ createdAt: -1 })
      .lean();
  }

  static async listForAdmin(filter: { status?: IInvoice["status"]; userId?: string } = {}) {
    const q: Record<string, unknown> = {};
    if (filter.status) q.status = filter.status;
    if (filter.userId) q.userId = filter.userId;
    return Invoice.find(q).sort({ createdAt: -1 }).limit(200).lean();
  }

  static async getById(id: string): Promise<InvoiceDoc | null> {
    return Invoice.findById(id);
  }

  static async sweepExpired(): Promise<number> {
    const r = await Invoice.updateMany(
      { status: "sent", dueDate: { $lt: new Date() } },
      { $set: { status: "expired" } }
    );
    return r.modifiedCount;
  }

  // Helper used by /admin/invoices/new flow (single user, no report)
  static async generateAdHoc(
    userId: Types.ObjectId | string,
    rows: ITradingReportRow[],
    periodStart: Date,
    periodEnd: Date
  ): Promise<{ invoiceId: string }> {
    if (rows.length === 0) throw new Error("NO_ROWS");
    const totalProfit = rows.reduce((s, r) => s + Math.max(0, r.balance - r.highWatermark), 0);
    if (totalProfit <= 0) throw new Error("NO_PROFIT");

    const lineItems: IInvoiceLineItem[] = [];
    for (const row of rows) {
      const fee = await this.calculatePerformanceFee(row);
      if (fee.grossFee <= 0) continue;
      lineItems.push({
        description: `${row.accountName} (${row.accountNumber}) — fee ${fee.basePct}%`,
        amount: fee.baseFee,
      });
      if (fee.addendumFee > 0) {
        lineItems.push({
          description: `${row.accountName} addendum ${fee.addendumPct}%`,
          amount: fee.addendumFee,
        });
      }
    }

    if (lineItems.length === 0) throw new Error("NO_FEE_LINES");

    const subtotal = lineItems.reduce((s, li) => s + li.amount, 0);
    const taxes = await this.calculateTaxes(subtotal);

    const inv = await Invoice.create({
      invoiceNo: await this.uniqueInvoiceNo(),
      userId,
      periodStart,
      periodEnd,
      lineItems,
      subtotal,
      taxes: {
        ppnPct: taxes.ppnPct,
        ppnAmount: taxes.ppnAmount,
        pphPct: taxes.pphPct,
        pphAmount: taxes.pphAmount,
      },
      total: taxes.total,
      status: "draft",
    });
    return { invoiceId: String(inv._id) };
  }

  private static async uniqueInvoiceNo(): Promise<string> {
    for (let i = 0; i < 5; i++) {
      const candidate = invoiceNo();
      const dup = await Invoice.exists({ invoiceNo: candidate });
      if (!dup) return candidate;
    }
    throw new Error("INVOICE_NO_GENERATION_FAILED");
  }
}
