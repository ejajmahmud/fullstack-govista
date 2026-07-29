import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Download, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { DateRangePicker, defaultRange } from "@/components/admin/DateRangePicker";
import { USER_STATUSES, type UserStatus } from "@/lib/db/types";

type Item = {
  email: string;
  fullName: string;
  phone: string;
  status: UserStatus;
  role: "user" | "admin";
  riskCategory: "conservative" | "moderate" | "aggressive" | null;
  riskScore: number | null;
  registeredAt: string;
  lastLoginAt: string | null;
};

type Summary = {
  totalUsers: number;
  byStatus: Record<UserStatus, number>;
  byRiskCategory: { conservative: number; moderate: number; aggressive: number; none: number };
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

const STATUS_LABEL: Record<UserStatus, string> = {
  pending_questionnaire: "Kuesioner",
  pending_activation: "Aktivasi",
  pending_onboarding: "Onboarding",
  pending_kyc_review: "Review KYC",
  active: "Aktif",
  kyc_rejected: "KYC Ditolak",
  suspended: "Ditangguhkan",
};

const STATUS_BADGE: Record<UserStatus, string> = {
  pending_questionnaire: "bg-slate-100 text-slate-700 ring-slate-200",
  pending_activation: "bg-blue-50 text-blue-700 ring-blue-200",
  pending_onboarding: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  pending_kyc_review: "bg-amber-50 text-amber-700 ring-amber-200",
  active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  kyc_rejected: "bg-red-50 text-red-700 ring-red-200",
  suspended: "bg-rose-50 text-rose-800 ring-rose-200",
};

function formatDateID(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function UsersReportPage() {
  const [range, setRange] = useState(defaultRange);
  const [statusFilter, setStatusFilter] = useState<UserStatus | "">("");
  const [riskFilter, setRiskFilter] = useState<"" | "conservative" | "moderate" | "aggressive">("");
  const [data, setData] = useState<{ summary: Summary; items: Item[] } | null>(null);

  useEffect(() => {
    setData(null);
    const params = new URLSearchParams({ from: range.from, to: range.to });
    if (statusFilter) params.set("status", statusFilter);
    if (riskFilter) params.set("riskCategory", riskFilter);
    let aborted = false;
    fetch(`/api/admin/reports/users?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => {
        if (aborted) return;
        setData(j.ok ? j.data : null);
      });
    return () => {
      aborted = true;
    };
  }, [range, statusFilter, riskFilter]);

  const downloadCsv = () => {
    const params = new URLSearchParams({ from: range.from, to: range.to });
    if (statusFilter) params.set("status", statusFilter);
    if (riskFilter) params.set("riskCategory", riskFilter);
    window.location.href = `/api/admin/reports/users.csv?${params.toString()}`;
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
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Laporan pengguna</h2>
            <p className="mt-1 text-sm text-slate-500">
              User yang terdaftar pada rentang tanggal, dengan filter status & profil risiko.
            </p>
          </div>
          <Button onClick={downloadCsv} variant="outline" className="rounded-xl">
            <Download className="mr-2 h-4 w-4" /> Unduh CSV
          </Button>
        </div>

        <div className="clay-sm space-y-3 p-4">
          <DateRangePicker from={range.from} to={range.to} onChange={setRange} />
          <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as UserStatus | "")}
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Semua status</option>
                {USER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Profil risiko</label>
              <select
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value as typeof riskFilter)}
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Semua</option>
                <option value="conservative">Conservative</option>
                <option value="moderate">Moderate</option>
                <option value="aggressive">Aggressive</option>
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <SummaryCard label="Total user" value={data?.summary.totalUsers ?? null} />
          <SummaryCard label="Conservative" value={data?.summary.byRiskCategory.conservative ?? null} />
          <SummaryCard label="Moderate" value={data?.summary.byRiskCategory.moderate ?? null} />
          <SummaryCard label="Aggressive" value={data?.summary.byRiskCategory.aggressive ?? null} />
        </div>

        <div className="clay-sm overflow-hidden">
          <div className="border-b border-slate-100 p-4">
            <h3 className="text-base font-semibold text-slate-900">
              Daftar pengguna {data && `(${data.items.length})`}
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
              <Users className="mb-2 h-8 w-8 text-slate-300" />
              Tidak ada user di rentang/filter ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="p-3 text-left">User</th>
                    <th className="p-3 text-left">Telepon</th>
                    <th className="p-3 text-left">Status</th>
                    <th className="p-3 text-left">Risiko</th>
                    <th className="p-3 text-left">Daftar</th>
                    <th className="p-3 text-left">Login terakhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((u) => (
                    <tr key={u.email} className="hover:bg-slate-50">
                      <td className="p-3">
                        <div className="font-medium text-slate-900">{u.fullName}</div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </td>
                      <td className="p-3 text-slate-600">{u.phone}</td>
                      <td className="p-3">
                        <span className={cn(
                          "rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                          STATUS_BADGE[u.status]
                        )}>
                          {STATUS_LABEL[u.status]}
                        </span>
                      </td>
                      <td className="p-3 text-slate-600">
                        {u.riskCategory ? (
                          <>
                            {u.riskCategory}{" "}
                            <span className="text-xs text-slate-400">({u.riskScore})</span>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="p-3 text-slate-600">{formatDateID(u.registeredAt)}</td>
                      <td className="p-3 text-slate-600">{formatDateID(u.lastLoginAt)}</td>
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

UsersReportPage.getLayout = withDashboardLayout("Laporan pengguna");

function SummaryCard({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="clay-sm p-4">
      <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</p>
      <div className="mt-2">
        {value === null ? <Skeleton className="h-7 w-12" /> : <p className="text-2xl font-bold text-slate-900">{value}</p>}
      </div>
    </div>
  );
}
