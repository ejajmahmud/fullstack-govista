import type { Types } from "mongoose";
import { Commission, Purchase, ServicePackage, AuditLog } from "@/lib/db/models";
import type { CommissionBeneficiaryType } from "@/lib/db/types";
import { PpnCalculator } from "@/lib/finance/ppn";
import { SystemConfigService } from "./SystemConfigService";
import { NotificationService } from "./NotificationService";

const formatIDR = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);

type PurchaseLike = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  amount: number;
  attribution?: { agentId?: Types.ObjectId };
  packageSnapshot: { name: string; type: string; price: number };
};

export class CommissionService {
  static computeAmount(baseAmount: number, pct: number): number {
    return Math.round((baseAmount * pct) / 100);
  }

  static async createFromPurchase(purchaseId: Types.ObjectId | string): Promise<void> {
    const purchase = await Purchase.findById(purchaseId);
    if (!purchase || purchase.status !== "paid") return;

    const pkg = await ServicePackage.findById(purchase.packageId).lean();
    if (!pkg) return;

    const ppnPct = (await SystemConfigService.get<number>("tax.ppn_pct")) ?? 11;
    const fallback = PpnCalculator.backOut(purchase.amount, ppnPct);
    const baseAmount = purchase.taxes?.nettAmount ?? fallback.nettAmount;
    const ppnAmount = purchase.taxes?.ppnAmount ?? fallback.ppnAmount;

    const devPct = pkg.developerCommissionPct ?? 0;
    if (devPct > 0) {
      await this.createRow(purchase, baseAmount, ppnAmount, "developer", undefined, devPct);
    }

    const hcId = purchase.attribution?.headCoordinatorId;
    const hcPct = pkg.headCoordinatorCommissionPct ?? 0;
    if (hcId && hcPct > 0) {
      await this.createRow(purchase, baseAmount, ppnAmount, "head_coordinator", hcId, hcPct);
    }
  }

  private static async createRow(
    purchase: PurchaseLike,
    baseAmount: number,
    ppnAmount: number,
    beneficiaryType: CommissionBeneficiaryType,
    beneficiaryUserId: Types.ObjectId | undefined,
    pct: number
  ): Promise<void> {
    const amount = this.computeAmount(baseAmount, pct);
    if (amount <= 0) return;

    try {
      await Commission.create({
        purchaseId: purchase._id,
        beneficiaryType,
        beneficiaryUserId,
        buyerUserId: purchase.userId,
        agentId: purchase.attribution?.agentId,
        packageSnapshot: {
          name: purchase.packageSnapshot.name,
          type: purchase.packageSnapshot.type,
          price: purchase.packageSnapshot.price,
        },
        grossAmount: purchase.amount,
        ppnAmount,
        baseAmount,
        pct,
        amount,
        status: "pending",
      });

      if (beneficiaryType === "head_coordinator" && beneficiaryUserId) {
        await NotificationService.sendInApp({
          userId: beneficiaryUserId,
          type: "commission_earned",
          tone: "info",
          title: "Komisi baru",
          body: `${formatIDR(amount)} dari ${purchase.packageSnapshot.name} (menunggu persetujuan).`,
          link: "/team/commissions",
        });
      }
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
    }
  }

  static async approve(id: string, actor: { id: string; email: string }): Promise<void> {
    const comm = await Commission.findById(id);
    if (!comm) throw new Error("COMMISSION_NOT_FOUND");
    if (comm.status !== "pending") throw new Error(`STATUS_NOT_PENDING:${comm.status}`);
    comm.status = "approved";
    comm.approvedAt = new Date();
    await comm.save();
    await AuditLog.create({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "commission.approve",
      metadata: { commissionId: id },
    });
  }

  static async markPaid(
    id: string,
    actor: { id: string; email: string },
    paymentRef: string,
    proofKey?: string
  ): Promise<void> {
    const set: Record<string, unknown> = { status: "paid", paidAt: new Date(), paymentRef };
    if (proofKey) set.paymentProofKey = proofKey;
    // Atomic transition — only one concurrent request can flip an unpaid row.
    const comm = await Commission.findOneAndUpdate(
      { _id: id, status: { $in: ["pending", "approved"] } },
      { $set: set },
      { new: true }
    );
    if (!comm) {
      const existing = await Commission.findById(id).select("status");
      if (!existing) throw new Error("COMMISSION_NOT_FOUND");
      if (existing.status === "paid") throw new Error("ALREADY_PAID");
      if (existing.status === "cancelled") throw new Error("STATUS_CANCELLED");
      throw new Error("STATUS_NOT_PAYABLE");
    }
    await AuditLog.create({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "commission.mark_paid",
      metadata: { commissionId: id, paymentRef, hasProof: Boolean(proofKey) },
    });
    if (comm.beneficiaryType === "head_coordinator" && comm.beneficiaryUserId) {
      await NotificationService.sendInApp({
        userId: comm.beneficiaryUserId,
        type: "commission_paid",
        tone: "success",
        title: "Komisi dibayar",
        body: `${formatIDR(comm.amount)} telah dikirim. Ref: ${paymentRef}`,
        link: "/team/commissions",
      });
    }
  }

  static async cancel(id: string, actor: { id: string; email: string }, reason: string): Promise<void> {
    const comm = await Commission.findById(id);
    if (!comm) throw new Error("COMMISSION_NOT_FOUND");
    if (comm.status === "paid") throw new Error("ALREADY_PAID");
    comm.status = "cancelled";
    comm.cancelledAt = new Date();
    comm.cancelledBy = actor.id as unknown as Types.ObjectId;
    comm.cancelReason = reason;
    await comm.save();
    await AuditLog.create({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "commission.cancel",
      metadata: { commissionId: id, reason },
    });
  }

  static async reconcile(): Promise<{ created: number }> {
    const since = new Date(Date.now() - 90 * 24 * 3600 * 1000);
    const purchases = await Purchase.find({ status: "paid", paidAt: { $gte: since } })
      .select("_id")
      .lean();
    let created = 0;
    for (const p of purchases) {
      const before = await Commission.countDocuments({ purchaseId: p._id });
      await this.createFromPurchase(p._id as Types.ObjectId);
      const after = await Commission.countDocuments({ purchaseId: p._id });
      created += after - before;
    }
    return { created };
  }
}
