import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { BarChart3 } from "lucide-react";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type Row = { agentId: string | null; agentName: string; count: number; gross: number; nett: number };
type Totals = { count: number; gross: number; nett: number };

const idr = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "sales.read.own");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName } };
};

function TeamSales() {
  const [data, setData] = useState<{ rows: Row[]; totals: Totals } | null>(null);

  useEffect(() => {
    fetch("/api/team/sales").then((r) => r.json()).then((j) => setData(j.ok ? j.data : { rows: [], totals: { count: 0, gross: 0, nett: 0 } }));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-navy-900">Penjualan per Agent</h1>
        <p className="text-xs text-slate-500">Rekap transaksi lunas — dasar perhitungan performance fee manual.</p>
      </div>

      <Card variant="glass" className="overflow-x-auto p-0">
        {data === null ? (
          <div className="space-y-2 p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
        ) : data.rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center">
            <BarChart3 className="h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">Belum ada penjualan lunas.</p>
          </div>
        ) : (
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-3">Agent</th>
                <th className="px-4 py-3 text-right">Transaksi</th>
                <th className="px-4 py-3 text-right">Gross</th>
                <th className="px-4 py-3 text-right">Nett</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.agentId ?? "direct"} className="border-t border-white/60">
                  <td className="px-4 py-3 font-medium text-navy-900">{r.agentName}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{r.count}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{idr(r.gross)}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{idr(r.nett)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-navy-100 font-semibold text-navy-900">
                <td className="px-4 py-3">Total</td>
                <td className="px-4 py-3 text-right tabular-nums">{data.totals.count}</td>
                <td className="px-4 py-3 text-right tabular-nums">{idr(data.totals.gross)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{idr(data.totals.nett)}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </Card>
    </div>
  );
}

TeamSales.getLayout = withDashboardLayout("Penjualan Agent");
export default TeamSales;
