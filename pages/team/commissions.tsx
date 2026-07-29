import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { HandCoins } from "lucide-react";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

type Row = {
  id: string;
  packageName: string;
  pct: number;
  amount: number;
  status: "pending" | "approved" | "paid" | "cancelled";
  createdAt: string;
};

const idr = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);
const date = (iso: string) => new Date(iso).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });

const STATUS: Record<Row["status"], { label: string; variant: "warning" | "info" | "success" | "danger" }> = {
  pending: { label: "Menunggu", variant: "warning" },
  approved: { label: "Disetujui", variant: "info" },
  paid: { label: "Dibayar", variant: "success" },
  cancelled: { label: "Dibatalkan", variant: "danger" },
};

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "commissions.read.own");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName } };
};

function TeamCommissions() {
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    fetch("/api/team/commissions").then((r) => r.json()).then((j) => setRows(j.ok ? j.data.items : []));
  }, []);

  const pending = (rows ?? []).filter((r) => r.status === "pending" || r.status === "approved").reduce((s, r) => s + r.amount, 0);
  const paid = (rows ?? []).filter((r) => r.status === "paid").reduce((s, r) => s + r.amount, 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-navy-900">Komisi Saya</h1>
        <p className="text-xs text-slate-500">Komisi koordinator dari setiap pembelian klien di jaringan Anda.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card variant="glass" className="p-5">
          <p className="text-xs uppercase tracking-wide text-slate-400">Belum dibayar</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-navy-900">{rows === null ? "…" : idr(pending)}</p>
        </Card>
        <Card variant="glass" className="p-5">
          <p className="text-xs uppercase tracking-wide text-slate-400">Sudah dibayar</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-emerald-700">{rows === null ? "…" : idr(paid)}</p>
        </Card>
      </div>

      <Card variant="glass" className="overflow-x-auto p-0">
        {rows === null ? (
          <div className="space-y-2 p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center">
            <HandCoins className="h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">Belum ada komisi.</p>
          </div>
        ) : (
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Paket</th>
                <th className="px-4 py-3 text-right">%</th>
                <th className="px-4 py-3 text-right">Nominal</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-white/60">
                  <td className="px-4 py-3 text-slate-500">{date(r.createdAt)}</td>
                  <td className="px-4 py-3">{r.packageName}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{r.pct}%</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{idr(r.amount)}</td>
                  <td className="px-4 py-3"><Badge variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

TeamCommissions.getLayout = withDashboardLayout("Komisi Saya");
export default TeamCommissions;
