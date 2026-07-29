import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { Receipt, Wallet, Users, TrendingUp, CalendarDays, Package } from "lucide-react";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type Earnings = {
  totals: { count: number; gross: number; nett: number };
  clientCount: number;
  byMonth: { year: number; month: number; count: number; gross: number; nett: number }[];
  byPackage: { name: string; count: number; gross: number; nett: number }[];
};

const idr = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);

const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "sales.read.own");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName } };
};

function SalesEarnings() {
  const [data, setData] = useState<Earnings | null>(null);

  useEffect(() => {
    fetch("/api/sales/earnings")
      .then((r) => r.json())
      .then((j) => setData(j.ok ? j.data : null))
      .catch(() => setData(null));
  }, []);

  if (!data) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-16 w-64 rounded-2xl" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  const tiles = [
    { label: "Transaksi lunas", value: String(data.totals.count), icon: Receipt },
    { label: "Penjualan (gross)", value: idr(data.totals.gross), icon: Wallet },
    { label: "Penjualan (nett)", value: idr(data.totals.nett), icon: TrendingUp },
    { label: "Klien", value: String(data.clientCount), icon: Users },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-navy-900">Laporan Keuangan Saya</h1>
        <p className="text-xs text-slate-500">
          Ringkasan penjualan yang diatribusikan ke Anda. Angka ini menjadi dasar perhitungan insentif penjualan Anda.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => {
          const Icon = t.icon;
          return (
            <Card key={t.label} variant="glass" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs uppercase tracking-wide text-slate-400">{t.label}</p>
                <span className="clay-accent flex h-8 w-8 items-center justify-center rounded-lg">
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-semibold tabular-nums text-navy-900">{t.value}</p>
            </Card>
          );
        })}
      </div>

      <Card variant="glass" className="overflow-x-auto p-0">
        <div className="flex items-center gap-2 px-5 pt-5">
          <CalendarDays className="h-4 w-4 text-slate-400" />
          <h2 className="text-sm font-semibold text-navy-900">Penjualan per Bulan</h2>
        </div>
        {data.byMonth.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">Belum ada penjualan lunas.</p>
        ) : (
          <table className="mt-3 w-full min-w-[520px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-5 py-2.5">Bulan</th>
                <th className="px-5 py-2.5 text-right">Transaksi</th>
                <th className="px-5 py-2.5 text-right">Gross</th>
                <th className="px-5 py-2.5 text-right">Nett</th>
              </tr>
            </thead>
            <tbody>
              {data.byMonth.map((m) => (
                <tr key={`${m.year}-${m.month}`} className="border-t border-white/60">
                  <td className="px-5 py-2.5">{MONTHS[m.month - 1]} {m.year}</td>
                  <td className="px-5 py-2.5 text-right tabular-nums">{m.count}</td>
                  <td className="px-5 py-2.5 text-right tabular-nums">{idr(m.gross)}</td>
                  <td className="px-5 py-2.5 text-right font-medium tabular-nums text-navy-900">{idr(m.nett)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card variant="glass" className="overflow-x-auto p-0">
        <div className="flex items-center gap-2 px-5 pt-5">
          <Package className="h-4 w-4 text-slate-400" />
          <h2 className="text-sm font-semibold text-navy-900">Penjualan per Paket</h2>
        </div>
        {data.byPackage.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">Belum ada penjualan lunas.</p>
        ) : (
          <table className="mt-3 w-full min-w-[520px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-5 py-2.5">Paket</th>
                <th className="px-5 py-2.5 text-right">Transaksi</th>
                <th className="px-5 py-2.5 text-right">Gross</th>
                <th className="px-5 py-2.5 text-right">Nett</th>
              </tr>
            </thead>
            <tbody>
              {data.byPackage.map((p) => (
                <tr key={p.name} className="border-t border-white/60">
                  <td className="px-5 py-2.5">{p.name}</td>
                  <td className="px-5 py-2.5 text-right tabular-nums">{p.count}</td>
                  <td className="px-5 py-2.5 text-right tabular-nums">{idr(p.gross)}</td>
                  <td className="px-5 py-2.5 text-right font-medium tabular-nums text-navy-900">{idr(p.nett)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

SalesEarnings.getLayout = withDashboardLayout("Laporan Keuangan Saya");
export default SalesEarnings;
