import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { ReportsService } from "@/lib/services/ReportsService";
import { parseRange, rangeForFilename } from "@/lib/services/reportRange";
import { Csv } from "@/lib/csv";

export default withMethod(
  "GET",
  AuthGuards.withPermission("reports.financial", async (req, res) => {
    const from = typeof req.query.from === "string" ? req.query.from : undefined;
    const to = typeof req.query.to === "string" ? req.query.to : undefined;

    let range;
    try {
      range = parseRange({ from, to });
    } catch (err) {
      return ApiResponse.error(res, "INVALID_RANGE", (err as Error).message, 400);
    }

    await Db.connect();
    const r = await ReportsService.financialReport(range.from, range.to);

    const partyLabel = (p: "developer" | "head_coordinator") =>
      p === "developer" ? "Developer" : "Koordinator";

    const csv = new Csv(["Bagian", "Item", "Jumlah (IDR)", "Count"]);
    csv.add(["Pendapatan", "Pembelian paket (gross incl PPN)", r.revenue.purchase.total, r.revenue.purchase.count]);
    csv.add(["Pendapatan", "  PPN paket (11%)", r.revenue.purchase.ppn, ""]);
    csv.add(["Pendapatan", "  Nett paket (excl PPN)", r.revenue.purchase.nett, ""]);
    for (const t of r.revenue.purchase.byType) {
      csv.add(["  Pembelian per tipe", t.type, t.total, t.count]);
    }
    csv.add(["Pendapatan", "Performance fee (subtotal)", r.revenue.invoice.subtotal, r.revenue.invoice.count]);
    csv.add(["Pendapatan", "TOTAL REVENUE pre-tax", r.revenue.totalRevenue, r.revenue.purchase.count + r.revenue.invoice.count]);
    csv.add(["Pendapatan", "Cash masuk (incl PPN)", r.revenue.cashIn, ""]);
    csv.add(["Pajak", "PPN paket dipungut", r.taxes.ppnFromPackages, ""]);
    csv.add(["Pajak", "PPN invoice dipungut (utang ke negara)", r.taxes.ppnCollected, ""]);
    csv.add(["Pajak", "PPh dipotong (kredit user)", r.taxes.pphWithheld, ""]);
    for (const party of r.liabilities.commissions.byParty) {
      for (const row of party.byPct) {
        csv.add(["Komisi", `${partyLabel(party.party)} ${row.pct}%`, row.total, row.count]);
      }
    }
    csv.add(["Komisi", "TOTAL komisi dibayar (periode)", r.liabilities.commissions.total, ""]);
    csv.add(["Komisi", "TUNGGAKAN komisi (belum dibayar, total)", r.liabilities.commissions.outstanding.total, r.liabilities.commissions.outstanding.count]);
    csv.add(["Net", "Nett Perusahaan (nett paket + invoice - komisi)", r.net.companyNet, ""]);
    csv.add(["Diskon", "Total diskon voucher (sudah dikurangi dari revenue)", r.vouchers.total, r.vouchers.count]);
    csv.add(["Pending", "Purchase belum bayar", r.pending.pendingPurchases.total, r.pending.pendingPurchases.count]);
    csv.add(["Pending", "Invoice belum lunas", r.pending.pendingInvoices.total, r.pending.pendingInvoices.count]);
    csv.add(["Pending", "Komisi belum dibayar", r.pending.pendingCommissions.total, r.pending.pendingCommissions.count]);

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="govista-financial-${rangeForFilename(range)}.csv"`
    );
    res.send(csv.toString());
  })
);
