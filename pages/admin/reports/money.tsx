import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Download, Wallet, Clock, AlertTriangle, X } from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";
import { DateRangePicker, defaultRange } from "@/components/admin/DateRangePicker";

type Item = {
  purchaseNo: string;
  createdAt: string;
  paidAt: string | null;
  userEmail: string;
  userFullName: string;
  packageName: string;
  packageType: string;
  amount: number;
  status: "pending" | "paid" | "failed" | "expired" | "refunded";
};

type Summary = {
  grossRevenue: number;
  paidCount: number;
  pendingCount: number;
  failedCount: number;
  expiredCount: number;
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

const STATUS_BADGE: Record<Item["status"], string> = {
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  failed: "bg-red-50 text-red-700 ring-red-200",
  expired: "bg-slate-50 text-slate-500 ring-slate-200",
  refunded: "bg-blue-50 text-blue-700 ring-blue-200",
};

function formatDateID(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function MoneyReportPage() {
  const [range, setRange] = useState(defaultRange);
  const [data, setData] = useState<{ summary: Summary; items: Item[] } | null>(null);

  useEffect(() => {
    setData(null);
    const params = new URLSearchParams({ from: range.from, to: range.to });
    let aborted = false;
    fetch(`/api/admin/reports/money?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => {
        if (aborted) return;
        if (j.ok) setData(j.data);
        else setData({ summary: { grossRevenue: 0, paidCount: 0, pendingCount: 0, failedCount: 0, expiredCount: 0 }, items: [] });
      });
    return () => {
      aborted = true;
    };
  }, [range]);

  const downloadCsv = () => {
    const params = new URLSearchParams({ from: range.from, to: range.to });
    window.location.href = `/api/admin/reports/money.csv?${params.toString()}`;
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
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Laporan keuangan</h2>
            <p className="mt-1 text-sm text-slate-500">
              Pendapatan dan transaksi pada rentang tanggal yang dipilih.
            </p>
          </div>
          <Button onClick={downloadCsv} variant="outline" className="rounded-xl">
            <Download className="mr-2 h-4 w-4" /> Unduh CSV
          </Button>
        </div>

        <div className="clay-sm p-4">
          <DateRangePicker from={range.from} to={range.to} onChange={setRange} />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Pendapatan kotor"
            value={data ? formatIDR(data.summary.grossRevenue) : null}
            icon={<Wallet className="h-5 w-5" />}
            tone="emerald"
          />
          <KpiCard
            label="Pembayaran berhasil"
            value={data ? String(data.summary.paidCount) : null}
            icon={<Wallet className="h-5 w-5" />}
            tone="emerald"
          />
          <KpiCard
            label="Pending"
            value={data ? String(data.summary.pendingCount) : null}
            icon={<Clock className="h-5 w-5" />}
            tone="amber"
          />
          <KpiCard
            label="Gagal / Kadaluarsa"
            value={data ? String(data.summary.failedCount + data.summary.expiredCount) : null}
            icon={<X className="h-5 w-5" />}
            tone="red"
          />
        </div>

        <div className="clay-sm overflow-hidden">
          <div className="border-b border-slate-100 p-4">
            <h3 className="text-base font-semibold text-slate-900">
              Daftar transaksi {data && `(${data.items.length})`}
            </h3>
          </div>
          {data === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : data.items.length === 0 ? (
            <div className="flex flex-col items-center p-12 text-center text-sm text-slate-500">
              <AlertTriangle className="mb-2 h-8 w-8 text-slate-300" />
              Tidak ada transaksi di rentang ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="p-3 text-left">No. Pesanan</th>
                    <th className="p-3 text-left">Tanggal</th>
                    <th className="p-3 text-left">User</th>
                    <th className="p-3 text-left">Paket</th>
                    <th className="p-3 text-right">Jumlah</th>
                    <th className="p-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((it) => (
                    <tr key={it.purchaseNo} className="hover:bg-slate-50">
                      <td className="p-3 font-mono text-xs">{it.purchaseNo}</td>
                      <td className="p-3 text-slate-600">{formatDateID(it.paidAt ?? it.createdAt)}</td>
                      <td className="p-3">
                        <div className="font-medium text-slate-900">{it.userFullName}</div>
                        <div className="text-xs text-slate-500">{it.userEmail}</div>
                      </td>
                      <td className="p-3">
                        <div className="font-medium text-slate-900">{it.packageName}</div>
                        <div className="text-xs text-slate-500">{it.packageType}</div>
                      </td>
                      <td className="p-3 text-right font-semibold text-slate-900">{formatIDR(it.amount)}</td>
                      <td className="p-3">
                        <span className={cn(
                          "rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                          STATUS_BADGE[it.status]
                        )}>
                          {it.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

MoneyReportPage.getLayout = withDashboardLayout("Laporan keuangan");

function KpiCard({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: string | null;
  icon: React.ReactNode;
  tone: "emerald" | "amber" | "red" | "ocean";
}) {
  const tones = {
    emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
    amber: "bg-amber-50 text-amber-700 border-amber-200",
    red: "bg-red-50 text-red-700 border-red-200",
    ocean: "bg-ocean-50 text-ocean-700 border-ocean-200",
  };
  return (
    <div className={cn("clay-sm border p-5", tones[tone])}>
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">{label}</p>
        <span className="opacity-70">{icon}</span>
      </div>
      <div className="mt-2">
        {value === null ? <Skeleton className="h-8 w-24" /> : <p className="text-2xl font-bold tracking-tight text-slate-900">{value}</p>}
      </div>
    </div>
  );
}
