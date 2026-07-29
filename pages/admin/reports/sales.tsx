import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { ArrowLeft, Download, BarChart3 } from "lucide-react";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatIDR } from "@/lib/utils";
import { DateRangePicker, defaultRange } from "@/components/admin/DateRangePicker";

type Row = { agentId: string | null; agentName: string; coordinatorName: string | null; count: number; gross: number; nett: number };
type Totals = { count: number; gross: number; nett: number };

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "reports.sales");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName } };
};

function SalesReportPage() {
  const [range, setRange] = useState(defaultRange);
  const [data, setData] = useState<{ rows: Row[]; totals: Totals } | null>(null);

  useEffect(() => {
    setData(null);
    const params = new URLSearchParams({ from: range.from, to: range.to });
    fetch(`/api/admin/reports/sales?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => setData(j.ok ? j.data : null));
  }, [range]);

  const downloadCsv = () => {
    const params = new URLSearchParams({ from: range.from, to: range.to });
    window.location.href = `/api/admin/reports/sales.csv?${params.toString()}`;
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link href="/admin/reports" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> Kembali
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Penjualan Agent</h2>
          <p className="mt-1 text-sm text-slate-500">Rekap transaksi lunas per agent — dasar perhitungan insentif penjualan (manual).</p>
        </div>
        <Button onClick={downloadCsv} variant="outline" className="rounded-xl">
          <Download className="mr-2 h-4 w-4" /> Unduh CSV
        </Button>
      </div>

      <div className="clay-sm p-4">
        <DateRangePicker from={range.from} to={range.to} onChange={setRange} />
      </div>

      <Card variant="glass" className="overflow-x-auto p-0">
        {data === null ? (
          <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
        ) : data.rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center">
            <BarChart3 className="h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">Belum ada penjualan lunas pada periode ini.</p>
          </div>
        ) : (
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-3">Agent</th>
                <th className="px-4 py-3">Koordinator</th>
                <th className="px-4 py-3 text-right">Transaksi</th>
                <th className="px-4 py-3 text-right">Gross</th>
                <th className="px-4 py-3 text-right">Nett</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.agentId ?? "direct"} className="border-t border-white/60">
                  <td className="px-4 py-3 font-medium text-navy-900">{r.agentName}</td>
                  <td className="px-4 py-3 text-slate-500">{r.coordinatorName ?? "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{r.count}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatIDR(r.gross)}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatIDR(r.nett)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-navy-100 font-semibold text-navy-900">
                <td className="px-4 py-3" colSpan={2}>Total</td>
                <td className="px-4 py-3 text-right tabular-nums">{data.totals.count}</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatIDR(data.totals.gross)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatIDR(data.totals.nett)}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </Card>
    </div>
  );
}

SalesReportPage.getLayout = withDashboardLayout("Penjualan Agent");
export default SalesReportPage;
