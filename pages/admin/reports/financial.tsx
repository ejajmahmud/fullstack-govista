import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  Download,
  Wallet,
  TrendingUp,
  TrendingDown,
  Receipt,
  Building2,
  Clock,
  Landmark,
  ChevronRight,
  HandCoins,
} from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";
import { DateRangePicker, defaultRange } from "@/components/admin/DateRangePicker";

type Report = {
  range: { from: string; to: string };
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
      outstanding: { count: number; total: number };
    };
  };
  taxes: { ppnFromPackages: number; ppnCollected: number; pphWithheld: number };
  net: { companyNet: number };
  vouchers: { count: number; total: number };
  pending: {
    pendingPurchases: { count: number; total: number };
    pendingInvoices: { count: number; total: number };
    pendingCommissions: { count: number; total: number };
  };
};

const PARTY_LABEL: Record<"developer" | "head_coordinator", string> = {
  developer: "Developer",
  head_coordinator: "Koordinator",
};

type Props = { email: string; name: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "reports.financial")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  return { props: { email: session.user.email ?? "", name: session.user.name ?? "" } };
};

const TYPE_LABEL: Record<string, string> = {
  education: "Education",
  signal: "Signal",
  ea: "EA / Auto Trade",
  combo: "Combo",
};

export default function FinancialReportPage() {
  const [range, setRange] = useState(defaultRange);
  const [data, setData] = useState<Report | null>(null);

  useEffect(() => {
    setData(null);
    const params = new URLSearchParams({ from: range.from, to: range.to });
    fetch(`/api/admin/reports/financial?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => setData(j.ok ? j.data : null));
  }, [range]);

  const downloadCsv = () => {
    const params = new URLSearchParams({ from: range.from, to: range.to });
    window.location.href = `/api/admin/reports/financial.csv?${params.toString()}`;
  };

  return (
    <>
      <div className="mx-auto max-w-6xl space-y-6">
        <Link
          href="/admin/reports"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali
        </Link>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Laporan Keuangan</h2>
            <p className="mt-1 text-sm text-slate-500">
              Konsolidasi pendapatan, pajak, dan kewajiban perusahaan dalam rentang tanggal.
            </p>
          </div>
          <Button onClick={downloadCsv} variant="outline" className="rounded-xl">
            <Download className="mr-2 h-4 w-4" /> Unduh CSV
          </Button>
        </div>

        <div className="clay-sm p-4">
          <DateRangePicker from={range.from} to={range.to} onChange={setRange} />
        </div>

        {data === null ? (
          <Skeleton className="h-96 w-full" />
        ) : (
          <>
            {/* Hero — the bottom-line number, stated plainly */}
            <div className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-6 shadow-glass-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Nett Perusahaan — laba periode ini
                </p>
                <TrendingUp className="h-5 w-5 text-emerald-600" />
              </div>
              <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-slate-900">
                {formatIDR(data.net.companyNet)}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                = Nett paket <b className="text-slate-700">{formatIDR(data.revenue.purchase.nett)}</b> + Performance fee{" "}
                <b className="text-slate-700">{formatIDR(data.revenue.invoice.subtotal)}</b> − Komisi dibayar{" "}
                <b className="text-slate-700">{formatIDR(data.liabilities.commissions.total)}</b>
              </p>
            </div>

            {/* Metric cards — klik untuk lihat rinciannya */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                label="Total Revenue"
                value={formatIDR(data.revenue.totalRevenue)}
                hint={`${data.revenue.purchase.count + data.revenue.invoice.count} transaksi lunas`}
                icon={<Wallet className="h-5 w-5" />}
                tone="ocean"
                href="/admin/reports/money"
              />
              <KpiCard
                label="Cash diterima"
                value={formatIDR(data.revenue.cashIn)}
                hint="Termasuk PPN yang akan disetor"
                icon={<Wallet className="h-5 w-5" />}
                tone="ocean"
              />
              <KpiCard
                label="Komisi dibayar"
                value={formatIDR(data.liabilities.commissions.total)}
                hint="Developer + koordinator (periode ini)"
                icon={<TrendingDown className="h-5 w-5" />}
                tone="rose"
                href="/admin/commissions?status=paid"
              />
              <KpiCard
                label="Komisi tunggakan"
                value={formatIDR(data.liabilities.commissions.outstanding.total)}
                hint={`${data.liabilities.commissions.outstanding.count} komisi belum dibayar (total)`}
                icon={<HandCoins className="h-5 w-5" />}
                tone="amber"
                href="/admin/commissions?status=unpaid"
              />
            </div>

            {/* Revenue breakdown */}
            <section className="clay p-6">
              <h3 className="text-base font-semibold text-slate-900">Pendapatan</h3>
              <p className="mt-1 text-xs text-slate-500">
                Pendapatan dari pembelian paket + performance fee yang sudah lunas dalam rentang ini.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Purchase */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Receipt className="h-4 w-4 text-slate-500" />
                    Pembelian paket
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {formatIDR(data.revenue.purchase.total)}
                  </p>
                  <p className="text-xs text-slate-500">{data.revenue.purchase.count} transaksi · gross incl PPN</p>

                  <div className="mt-3 space-y-1 border-t border-slate-200 pt-3 text-xs">
                    <Row label="PPN 11% (−)" value={formatIDR(data.revenue.purchase.ppn)} />
                    <Row label="Nett perusahaan" value={formatIDR(data.revenue.purchase.nett)} bold />
                  </div>

                  {data.revenue.purchase.byType.length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-3">
                      {data.revenue.purchase.byType.map((t) => (
                        <div key={t.type} className="flex items-center justify-between text-xs">
                          <span className="text-slate-600">
                            {TYPE_LABEL[t.type] ?? t.type}{" "}
                            <span className="text-slate-400">({t.count})</span>
                          </span>
                          <span className="font-medium text-slate-900">{formatIDR(t.total)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Invoice (perf fee) */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Receipt className="h-4 w-4 text-slate-500" />
                    Performance fee (invoice)
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {formatIDR(data.revenue.invoice.subtotal)}
                  </p>
                  <p className="text-xs text-slate-500">
                    {data.revenue.invoice.count} invoice · subtotal pre-tax
                  </p>

                  <div className="mt-3 space-y-1 border-t border-slate-200 pt-3 text-xs">
                    <Row label="PPN dipungut (+)" value={formatIDR(data.revenue.invoice.ppnCollected)} />
                    <Row label="PPh dipotong (−)" value={formatIDR(data.revenue.invoice.pphWithheld)} />
                    <Row
                      label="Grand total dibayar"
                      value={formatIDR(data.revenue.invoice.grandTotalPaid)}
                      bold
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Tax position */}
            <section className="rounded-3xl border border-amber-200 bg-amber-50/40 p-6 shadow-glass-sm">
              <div className="flex items-start gap-3">
                <Landmark className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div className="flex-1">
                  <h3 className="text-base font-semibold text-slate-900">Posisi Pajak</h3>
                  <p className="mt-1 text-xs text-slate-600">
                    PPN dipungut wajib disetor ke negara. PPh adalah pajak yang dipotong (final) dan
                    menjadi kredit pajak bagi user.
                  </p>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-amber-200 bg-white p-3">
                      <p className="text-xs text-slate-500">PPN dipungut (paket + invoice)</p>
                      <p className="mt-1 text-lg font-bold text-amber-800">
                        {formatIDR(data.taxes.ppnFromPackages + data.taxes.ppnCollected)}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        Paket {formatIDR(data.taxes.ppnFromPackages)} · Invoice {formatIDR(data.taxes.ppnCollected)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-amber-200 bg-white p-3">
                      <p className="text-xs text-slate-500">PPh dipotong (kredit user)</p>
                      <p className="mt-1 text-lg font-bold text-amber-800">
                        {formatIDR(data.taxes.pphWithheld)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Liabilities — commission breakdown per party */}
            <section className="rounded-3xl border border-rose-200 bg-rose-50/30 p-6 shadow-glass-sm">
              <div className="flex items-start gap-3">
                <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-slate-900">Kewajiban Komisi</h3>
                    <Link
                      href="/admin/commissions?status=unpaid"
                      className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-rose-700 hover:underline"
                    >
                      Kelola komisi <ChevronRight className="h-3 w-3" />
                    </Link>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Komisi (dari nilai nett) untuk developer & koordinator.
                  </p>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-rose-200 bg-white p-3">
                      <p className="text-xs text-slate-500">Dibayar (periode ini)</p>
                      <p className="mt-1 text-2xl font-bold tabular-nums text-rose-700">
                        {formatIDR(data.liabilities.commissions.total)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-amber-200 bg-white p-3">
                      <p className="text-xs text-slate-500">Tunggakan (belum dibayar · total)</p>
                      <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700">
                        {formatIDR(data.liabilities.commissions.outstanding.total)}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {data.liabilities.commissions.outstanding.count} komisi menunggu pembayaran
                      </p>
                    </div>
                  </div>
                  {data.liabilities.commissions.byParty.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">Belum ada komisi dibayar pada periode ini.</p>
                  ) : (
                    <div className="mt-3 overflow-x-auto rounded-2xl border border-rose-200 bg-white">
                      <table className="w-full min-w-[420px] text-xs">
                        <thead className="text-left text-slate-400">
                          <tr>
                            <th className="px-3 py-2">Pihak</th>
                            <th className="px-3 py-2 text-right">%</th>
                            <th className="px-3 py-2 text-right">Transaksi</th>
                            <th className="px-3 py-2 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.liabilities.commissions.byParty.flatMap((party) =>
                            party.byPct.map((row) => (
                              <tr key={`${party.party}-${row.pct}`} className="border-t border-rose-100">
                                <td className="px-3 py-2 font-medium text-slate-800">{PARTY_LABEL[party.party]}</td>
                                <td className="px-3 py-2 text-right tabular-nums">{row.pct}%</td>
                                <td className="px-3 py-2 text-right tabular-nums">{row.count}</td>
                                <td className="px-3 py-2 text-right font-semibold tabular-nums text-rose-700">{formatIDR(row.total)}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Voucher discounts */}
            <section className="rounded-3xl border border-amber-200 bg-amber-50/30 p-6 shadow-glass-sm">
              <div className="flex items-start gap-3">
                <Wallet className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Diskon voucher</h3>
                  <p className="mt-1 text-xs text-slate-600">
                    Total potongan harga dari voucher yang dipakai user — sudah dikurangkan dari Total Revenue di atas.
                  </p>
                  <p className="mt-3 text-2xl font-bold text-amber-700">
                    {formatIDR(data.vouchers.total)}
                  </p>
                  <p className="text-xs text-slate-500">
                    {data.vouchers.count} pembelian pakai voucher
                  </p>
                </div>
              </div>
            </section>

            {/* Pending exposure */}
            <section className="clay p-6">
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />
                <div className="flex-1">
                  <h3 className="text-base font-semibold text-slate-900">Pending (belum di-realisasi)</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Belum dihitung di P&L sampai status berubah ke <code>paid</code>.
                  </p>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <PendingItem
                      label="Pembelian"
                      count={data.pending.pendingPurchases.count}
                      total={data.pending.pendingPurchases.total}
                    />
                    <PendingItem
                      label="Invoice"
                      count={data.pending.pendingInvoices.count}
                      total={data.pending.pendingInvoices.total}
                    />
                    <PendingItem
                      label="Komisi (pending)"
                      count={data.pending.pendingCommissions.count}
                      total={data.pending.pendingCommissions.total}
                    />
                  </div>
                </div>
              </div>
            </section>

            <p className="text-center text-xs text-slate-400">
              Periode {new Date(data.range.from).toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}
              {" – "}
              {new Date(data.range.to).toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}
            </p>
          </>
        )}
      </div>
    </>
  );
}

FinancialReportPage.getLayout = withDashboardLayout("Laporan Keuangan");

function KpiCard({
  label,
  value,
  hint,
  icon,
  tone,
  href,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
  tone: "emerald" | "ocean" | "rose" | "amber";
  href?: string;
}) {
  const tones = {
    emerald: { border: "border-emerald-200", bg: "bg-emerald-50/60", text: "text-emerald-700" },
    ocean: { border: "border-ocean-200", bg: "bg-ocean-50/60", text: "text-ocean-700" },
    rose: { border: "border-rose-200", bg: "bg-rose-50/60", text: "text-rose-700" },
    amber: { border: "border-amber-200", bg: "bg-amber-50/60", text: "text-amber-700" },
  };
  const t = tones[tone];
  const inner = (
    <>
      <div className="flex items-center justify-between">
        <p className={cn("text-xs font-medium uppercase tracking-wider", t.text)}>{label}</p>
        <span className={cn("opacity-70", t.text)}>{icon}</span>
      </div>
      <p className="mt-2 text-lg font-bold tracking-tight tabular-nums text-slate-900">{value}</p>
      <div className="mt-1 flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">{hint}</p>
        {href && (
          <span className={cn("inline-flex shrink-0 items-center gap-0.5 text-xs font-medium", t.text)}>
            Detail <ChevronRight className="h-3 w-3" />
          </span>
        )}
      </div>
    </>
  );
  const base = cn("block rounded-2xl border p-5 shadow-glass-sm", t.border, t.bg);
  if (href) {
    return (
      <Link
        href={href}
        className={cn(base, "cursor-pointer transition hover:-translate-y-0.5 hover:shadow-glass focus:outline-none focus-visible:ring-2 focus-visible:ring-navy-400")}
      >
        {inner}
      </Link>
    );
  }
  return <div className={base}>{inner}</div>;
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-slate-600">{label}</span>
      <span className={cn(bold ? "font-bold text-slate-900" : "font-medium text-slate-700")}>
        {value}
      </span>
    </div>
  );
}

function PendingItem({ label, count, total }: { label: string; count: number; total: number }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-base font-semibold text-slate-900">{formatIDR(total)}</p>
      <p className="text-xs text-slate-400">{count} item</p>
    </div>
  );
}
