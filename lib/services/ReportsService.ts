import { Types } from "mongoose";
import {
  Commission,
  Invoice,
  Purchase,
  User,
  type PurchaseStatus,
  type UserStatus,
} from "@/lib/db/models";
import type { UserRole } from "@/lib/db/types";

const MAX_ROWS = 5000;

export type MoneyReportItem = {
  purchaseNo: string;
  createdAt: Date;
  paidAt: Date | null;
  userEmail: string;
  userFullName: string;
  packageName: string;
  packageType: string;
  amount: number;
  status: PurchaseStatus;
};

export type MoneyReportSummary = {
  grossRevenue: number;
  paidCount: number;
  pendingCount: number;
  failedCount: number;
  expiredCount: number;
  range: { from: Date; to: Date };
};

export type UsersReportItem = {
  email: string;
  fullName: string;
  phone: string;
  status: UserStatus;
  role: UserRole;
  riskCategory: "conservative" | "moderate" | "aggressive" | null;
  riskScore: number | null;
  registeredAt: Date;
  lastLoginAt: Date | null;
  kycSubmittedAt: Date | null;
  kycReviewedAt: Date | null;
};

export type UsersReportSummary = {
  totalUsers: number;
  byStatus: Record<UserStatus, number>;
  byRiskCategory: { conservative: number; moderate: number; aggressive: number; none: number };
  range: { from: Date; to: Date };
};

export type UsersReportFilter = {
  status?: UserStatus;
  riskCategory?: "conservative" | "moderate" | "aggressive";
};

export class ReportsService {
  static async moneyReport(
    from: Date,
    to: Date
  ): Promise<{ summary: MoneyReportSummary; items: MoneyReportItem[] }> {
    const dateFilter = { createdAt: { $gte: from, $lte: to } };

    const [agg, purchases] = await Promise.all([
      Purchase.aggregate<{ _id: string; count: number; revenue: number }>([
        { $match: dateFilter },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            revenue: { $sum: { $cond: [{ $eq: ["$status", "paid"] }, "$amount", 0] } },
          },
        },
      ]),
      Purchase.find(dateFilter)
        .populate<{ userId: { email: string; fullName: string } | null }>("userId", "email fullName")
        .sort({ createdAt: -1 })
        .limit(MAX_ROWS)
        .lean(),
    ]);

    const byStatus = new Map(agg.map((a) => [a._id, a]));
    const grossRevenue = byStatus.get("paid")?.revenue ?? 0;

    const items: MoneyReportItem[] = purchases.map((p) => {
      const u = p.userId as unknown as { email?: string; fullName?: string } | null;
      return {
        purchaseNo: p.purchaseNo,
        createdAt: p.createdAt,
        paidAt: p.paidAt ?? null,
        userEmail: u?.email ?? "(deleted)",
        userFullName: u?.fullName ?? "(deleted)",
        packageName: p.packageSnapshot.name,
        packageType: p.packageSnapshot.type,
        amount: p.amount,
        status: p.status,
      };
    });

    return {
      summary: {
        grossRevenue,
        paidCount: byStatus.get("paid")?.count ?? 0,
        pendingCount: byStatus.get("pending")?.count ?? 0,
        failedCount: byStatus.get("failed")?.count ?? 0,
        expiredCount: byStatus.get("expired")?.count ?? 0,
        range: { from, to },
      },
      items,
    };
  }

  static async usersReport(
    from: Date,
    to: Date,
    filter: UsersReportFilter = {}
  ): Promise<{ summary: UsersReportSummary; items: UsersReportItem[] }> {
    const dateFilter: Record<string, unknown> = {
      role: "user",
      createdAt: { $gte: from, $lte: to },
    };
    if (filter.status) dateFilter.status = filter.status;
    if (filter.riskCategory) dateFilter.riskCategory = filter.riskCategory;

    const [users, byStatusAgg, byRiskAgg, totalUsers] = await Promise.all([
      User.find(dateFilter)
        .select("email fullName phone status role riskCategory riskScore lastLoginAt kycSubmittedAt kycReviewedAt createdAt")
        .sort({ createdAt: -1 })
        .limit(MAX_ROWS)
        .lean(),
      User.aggregate<{ _id: UserStatus; count: number }>([
        { $match: dateFilter },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      User.aggregate<{ _id: string | null; count: number }>([
        { $match: dateFilter },
        { $group: { _id: "$riskCategory", count: { $sum: 1 } } },
      ]),
      User.countDocuments(dateFilter),
    ]);

    const byStatus = {
      pending_questionnaire: 0,
      pending_activation: 0,
      pending_onboarding: 0,
      pending_kyc_review: 0,
      active: 0,
      kyc_rejected: 0,
      suspended: 0,
    } as Record<UserStatus, number>;
    for (const r of byStatusAgg) byStatus[r._id] = r.count;

    const byRiskCategory = { conservative: 0, moderate: 0, aggressive: 0, none: 0 };
    for (const r of byRiskAgg) {
      const k = (r._id ?? "none") as keyof typeof byRiskCategory;
      byRiskCategory[k] = r.count;
    }

    const items: UsersReportItem[] = users.map((u) => ({
      email: u.email,
      fullName: u.fullName,
      phone: u.phone,
      status: u.status,
      role: u.role,
      riskCategory: u.riskCategory ?? null,
      riskScore: u.riskScore ?? null,
      registeredAt: u.createdAt,
      lastLoginAt: u.lastLoginAt ?? null,
      kycSubmittedAt: u.kycSubmittedAt ?? null,
      kycReviewedAt: u.kycReviewedAt ?? null,
    }));

    return {
      summary: { totalUsers, byStatus, byRiskCategory, range: { from, to } },
      items,
    };
  }

  /**
   * Consolidated financial report — P&L view of money flowing IN (revenue) and
   * OUT (liabilities) within a date range.
   *
   * **Pendapatan / Revenue:**
   * - Pembelian paket (purchase.paid amount) — gross
   * - Performance fee invoice (invoice.paid subtotal) — net of taxes
   *
   * **Liability / Outflow:**
   * - Komisi yang sudah dibayar (commission.paid amount)
   *
   * **Tax position:**
   * - PPN dipungut: jumlah PPN dari invoice yang sudah lunas (harus disetor ke negara)
   * - PPh dipotong: jumlah PPh dari invoice yang sudah lunas (creditable buat user)
   *
   * **Net:** revenue total - commissions paid (gross profit before
   * operating expenses)
   */
  static async financialReport(
    from: Date,
    to: Date
  ): Promise<FinancialReport> {
    const range = { from, to };

    // 1. Purchase revenue (paid only)
    const [purchaseAgg, purchaseByType] = await Promise.all([
      Purchase.aggregate<{ count: number; total: number; ppn: number; nett: number }>([
        { $match: { status: "paid", paidAt: { $gte: from, $lte: to } } },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            total: { $sum: "$amount" },
            ppn: { $sum: { $ifNull: ["$taxes.ppnAmount", 0] } },
            nett: { $sum: { $ifNull: ["$taxes.nettAmount", "$amount"] } },
          },
        },
      ]),
      Purchase.aggregate<{ _id: string; count: number; total: number }>([
        { $match: { status: "paid", paidAt: { $gte: from, $lte: to } } },
        {
          $group: {
            _id: "$packageSnapshot.type",
            count: { $sum: 1 },
            total: { $sum: "$amount" },
          },
        },
        { $sort: { total: -1 } },
      ]),
    ]);
    const purchaseRevenue = {
      count: purchaseAgg[0]?.count ?? 0,
      total: purchaseAgg[0]?.total ?? 0,
      ppn: purchaseAgg[0]?.ppn ?? 0,
      nett: purchaseAgg[0]?.nett ?? 0,
      byType: purchaseByType.map((row) => ({
        type: row._id,
        count: row.count,
        total: row.total,
      })),
    };

    // 2. Invoice revenue (paid only). subtotal = pre-tax service fee, total = grand total
    const invoiceAgg = await Invoice.aggregate<{
      count: number;
      subtotal: number;
      ppnTotal: number;
      pphTotal: number;
      grandTotal: number;
    }>([
      { $match: { status: "paid", paidAt: { $gte: from, $lte: to } } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          subtotal: { $sum: "$subtotal" },
          ppnTotal: { $sum: "$taxes.ppnAmount" },
          pphTotal: { $sum: "$taxes.pphAmount" },
          grandTotal: { $sum: "$total" },
        },
      },
    ]);
    const invoiceRevenue = {
      count: invoiceAgg[0]?.count ?? 0,
      subtotal: invoiceAgg[0]?.subtotal ?? 0,
      ppnCollected: invoiceAgg[0]?.ppnTotal ?? 0,
      pphWithheld: invoiceAgg[0]?.pphTotal ?? 0,
      grandTotalPaid: invoiceAgg[0]?.grandTotal ?? 0,
    };

    // 3. Commissions paid (outflow) — breakdown per party + pct.
    const commRows = await Commission.aggregate<{
      _id: { party: "developer" | "head_coordinator"; pct: number };
      count: number;
      total: number;
    }>([
      { $match: { status: "paid", paidAt: { $gte: from, $lte: to } } },
      { $group: { _id: { party: "$beneficiaryType", pct: "$pct" }, count: { $sum: 1 }, total: { $sum: "$amount" } } },
    ]);
    const byPartyMap = new Map<
      string,
      { party: "developer" | "head_coordinator"; count: number; total: number; byPct: { pct: number; count: number; total: number }[] }
    >();
    let commissionsTotal = 0;
    for (const r of commRows) {
      commissionsTotal += r.total;
      const key = r._id.party;
      if (!byPartyMap.has(key)) byPartyMap.set(key, { party: r._id.party, count: 0, total: 0, byPct: [] });
      const p = byPartyMap.get(key)!;
      p.count += r.count;
      p.total += r.total;
      p.byPct.push({ pct: r._id.pct, count: r.count, total: r.total });
    }
    const commissionsOutflow = { byParty: Array.from(byPartyMap.values()), total: commissionsTotal };

    // 3b. Outstanding commission liability — company-wide, all-time unpaid
    //     (no date window). This is the true "tunggakan" owed to HC + developer.
    const outstandingAgg = await Commission.aggregate<{ count: number; total: number }>([
      { $match: { status: { $in: ["pending", "approved"] } } },
      { $group: { _id: null, count: { $sum: 1 }, total: { $sum: "$amount" } } },
    ]);
    const commissionsOutstanding = {
      count: outstandingAgg[0]?.count ?? 0,
      total: outstandingAgg[0]?.total ?? 0,
    };

    // 4. Voucher discounts granted on paid purchases (foregone revenue).
    //    This is informational — purchaseRevenue.total already reflects the
    //    discounted amount, so don't double-count.
    const voucherAgg = await Purchase.aggregate<{ count: number; total: number }>([
      {
        $match: {
          status: "paid",
          paidAt: { $gte: from, $lte: to },
          discountAmount: { $gt: 0 },
        },
      },
      { $group: { _id: null, count: { $sum: 1 }, total: { $sum: "$discountAmount" } } },
    ]);
    const voucherDiscounts = {
      count: voucherAgg[0]?.count ?? 0,
      total: voucherAgg[0]?.total ?? 0,
    };

    // 5. Pending exposure (not yet hit P&L)
    const [pendingPurchase, pendingInvoice, pendingCommission] = await Promise.all([
      Purchase.aggregate<{ count: number; total: number }>([
        { $match: { status: "pending", createdAt: { $gte: from, $lte: to } } },
        { $group: { _id: null, count: { $sum: 1 }, total: { $sum: "$amount" } } },
      ]),
      Invoice.aggregate<{ count: number; total: number }>([
        { $match: { status: { $in: ["sent", "approved", "pending_approval"] }, createdAt: { $gte: from, $lte: to } } },
        { $group: { _id: null, count: { $sum: 1 }, total: { $sum: "$total" } } },
      ]),
      Commission.aggregate<{ count: number; total: number }>([
        { $match: { status: { $in: ["pending", "approved"] }, createdAt: { $gte: from, $lte: to } } },
        { $group: { _id: null, count: { $sum: 1 }, total: { $sum: "$amount" } } },
      ]),
    ]);

    const pending = {
      pendingPurchases: {
        count: pendingPurchase[0]?.count ?? 0,
        total: pendingPurchase[0]?.total ?? 0,
      },
      pendingInvoices: {
        count: pendingInvoice[0]?.count ?? 0,
        total: pendingInvoice[0]?.total ?? 0,
      },
      pendingCommissions: {
        count: pendingCommission[0]?.count ?? 0,
        total: pendingCommission[0]?.total ?? 0,
      },
    };

    const totalRevenue = purchaseRevenue.total + invoiceRevenue.subtotal;
    const cashIn = purchaseRevenue.total + invoiceRevenue.grandTotalPaid;
    const companyNet = purchaseRevenue.nett + invoiceRevenue.subtotal - commissionsOutflow.total;

    return {
      range,
      revenue: {
        purchase: purchaseRevenue,
        invoice: invoiceRevenue,
        totalRevenue,
        cashIn,
      },
      liabilities: {
        commissions: { ...commissionsOutflow, outstanding: commissionsOutstanding },
      },
      taxes: {
        ppnFromPackages: purchaseRevenue.ppn,
        ppnCollected: invoiceRevenue.ppnCollected,
        pphWithheld: invoiceRevenue.pphWithheld,
      },
      net: {
        companyNet,
      },
      vouchers: voucherDiscounts,
      pending,
    };
  }

  static async salesReport(
    from: Date,
    to: Date,
    scope?: { agentId?: string; headCoordinatorId?: string }
  ): Promise<{
    rows: Array<{ agentId: string | null; agentName: string; coordinatorName: string | null; count: number; gross: number; nett: number }>;
    totals: { count: number; gross: number; nett: number };
  }> {
    let agentIds: Types.ObjectId[] | null = null;
    if (scope?.agentId) agentIds = [new Types.ObjectId(scope.agentId)];
    else if (scope?.headCoordinatorId) {
      const scopedAgents = await User.find({ role: "agent", headCoordinatorId: scope.headCoordinatorId })
        .select("_id")
        .lean();
      agentIds = scopedAgents.map((a) => a._id as Types.ObjectId);
    }

    const match: Record<string, unknown> = { status: "paid", paidAt: { $gte: from, $lte: to } };
    if (agentIds) match["attribution.agentId"] = { $in: agentIds };

    const agg = await Purchase.aggregate<{ _id: Types.ObjectId | null; count: number; gross: number; nett: number }>([
      { $match: match },
      {
        $group: {
          _id: "$attribution.agentId",
          count: { $sum: 1 },
          gross: { $sum: "$amount" },
          nett: { $sum: { $ifNull: ["$taxes.nettAmount", "$amount"] } },
        },
      },
      { $sort: { gross: -1 } },
    ]);

    const ids = agg.map((r) => r._id).filter(Boolean) as Types.ObjectId[];
    const agents = await User.find({ _id: { $in: ids } })
      .select("fullName headCoordinatorId")
      .populate("headCoordinatorId", "fullName")
      .lean();
    const info = new Map(
      agents.map((a) => [
        String(a._id),
        { name: a.fullName, coord: (a.headCoordinatorId as unknown as { fullName?: string })?.fullName ?? null },
      ])
    );

    const rows = agg.map((r) => {
      const meta = r._id ? info.get(String(r._id)) : undefined;
      return {
        agentId: r._id ? String(r._id) : null,
        agentName: r._id ? meta?.name ?? "—" : "Direct / tanpa agent",
        coordinatorName: meta?.coord ?? null,
        count: r.count,
        gross: r.gross,
        nett: r.nett,
      };
    });
    const totals = rows.reduce(
      (t, r) => ({ count: t.count + r.count, gross: t.gross + r.gross, nett: t.nett + r.nett }),
      { count: 0, gross: 0, nett: 0 }
    );
    return { rows, totals };
  }
}

export type FinancialReport = {
  range: { from: Date; to: Date };
  revenue: {
    purchase: {
      count: number;
      total: number;
      ppn: number;
      nett: number;
      byType: Array<{ type: string; count: number; total: number }>;
    };
    invoice: {
      count: number;
      subtotal: number;
      ppnCollected: number;
      pphWithheld: number;
      grandTotalPaid: number;
    };
    totalRevenue: number;
    cashIn: number;
  };
  liabilities: {
    commissions: {
      byParty: Array<{
        party: "developer" | "head_coordinator";
        count: number;
        total: number;
        byPct: Array<{ pct: number; count: number; total: number }>;
      }>;
      total: number;
      /** All-time unpaid commission owed (tunggakan), no date window. */
      outstanding: { count: number; total: number };
    };
  };
  taxes: {
    ppnFromPackages: number;
    ppnCollected: number;
    pphWithheld: number;
  };
  net: {
    companyNet: number;
  };
  vouchers: {
    count: number;
    /** Total Rp discount granted across paid purchases — already deducted from revenue. */
    total: number;
  };
  pending: {
    pendingPurchases: { count: number; total: number };
    pendingInvoices: { count: number; total: number };
    pendingCommissions: { count: number; total: number };
  };
};
