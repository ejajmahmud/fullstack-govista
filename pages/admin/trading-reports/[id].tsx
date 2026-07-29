import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { ArrowLeft, FileText, Search } from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";

type Row = {
  accountName: string;
  accountNumber: string;
  balance: number;
  highWatermark: number;
  profit: number;
  userId: string | null;
  userEmail: string | null;
  userFullName: string | null;
};

type Detail = {
  id: string;
  originalFilename: string;
  periodStart: string;
  periodEnd: string;
  status: string;
  rowCount: number;
  rows: Row[];
};

type UserOption = { id: string; email: string; fullName: string };

type Props = { email: string; name: string; reportId: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "system.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  const reportId = ctx.params?.id;
  if (typeof reportId !== "string") return { notFound: true };
  return { props: { email: session.user.email ?? "", name: session.user.name ?? "", reportId } };
};

export default function TradingReportDetailPage(props: Props) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genResult, setGenResult] = useState<{ created: number; skipped: number } | null>(null);

  // user picker per row
  const [activeRow, setActiveRow] = useState<string | null>(null);
  const [searchQ, setSearchQ] = useState("");
  const [userResults, setUserResults] = useState<UserOption[]>([]);
  const [searching, setSearching] = useState(false);

  const load = useCallback(async () => {
    setDetail(null);
    const r = await fetch(`/api/admin/trading-reports/${props.reportId}`);
    const j = await r.json();
    if (j.ok) setDetail(j.data);
  }, [props.reportId]);

  useEffect(() => {
    void load();
  }, [load]);

  const matchRow = async (accountNumber: string, userId: string) => {
    await fetch(`/api/admin/trading-reports/${props.reportId}/match`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accountNumber, userId }),
    });
    setActiveRow(null);
    setSearchQ("");
    setUserResults([]);
    await load();
  };

  const searchUsers = async (q: string) => {
    if (q.length < 2) {
      setUserResults([]);
      return;
    }
    setSearching(true);
    try {
      const r = await fetch(`/api/admin/users?status=all&role=user&q=${encodeURIComponent(q)}`);
      const j = await r.json();
      if (j.ok) setUserResults(j.data.items.slice(0, 8));
    } finally {
      setSearching(false);
    }
  };

  const generate = async () => {
    setError(null);
    setGenerating(true);
    setGenResult(null);
    try {
      const r = await fetch(`/api/admin/trading-reports/${props.reportId}/generate-invoices`, {
        method: "POST",
      });
      const j = await r.json();
      if (!j.ok) {
        setError(j.error?.message ?? "Gagal");
        return;
      }
      setGenResult({ created: j.data.created.length, skipped: j.data.skipped });
      await load();
    } finally {
      setGenerating(false);
    }
  };

  if (detail === null) {
    return (
      <>
        <div className="mx-auto max-w-5xl">
          <Skeleton className="h-96 w-full" />
        </div>
      </>
    );
  }

  const matched = detail.rows.filter((r) => !!r.userId).length;
  const profitable = detail.rows.filter((r) => r.profit > 0).length;

  return (
    <>
      <div className="mx-auto max-w-5xl space-y-6">
        <Link
          href="/admin/trading-reports"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali
        </Link>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">{detail.originalFilename}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {new Date(detail.periodStart).toLocaleDateString("id-ID")} –{" "}
              {new Date(detail.periodEnd).toLocaleDateString("id-ID")} · {detail.rowCount} baris ·{" "}
              {matched} ter-match · {profitable} profitable
            </p>
          </div>
          <Button variant="clay" onClick={generate} disabled={generating || matched === 0}>
            <FileText className="mr-1 h-4 w-4" />
            {generating ? "Generating…" : "Generate invoice draft"}
          </Button>
        </div>

        {error && <div className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
        {genResult && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            <Link href="/admin/invoices?status=draft" className="font-medium underline">
              {genResult.created} invoice draft dibuat
            </Link>
            , {genResult.skipped} dilewati (belum match / tidak profitable / sudah ada).
          </div>
        )}

        <div className="clay-sm overflow-hidden bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="p-3 text-left">No. Akun</th>
                  <th className="p-3 text-left">Nama</th>
                  <th className="p-3 text-right">Saldo</th>
                  <th className="p-3 text-right">HWM</th>
                  <th className="p-3 text-right">Profit</th>
                  <th className="p-3 text-left">User</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detail.rows.map((row) => (
                  <tr key={row.accountNumber} className={cn("hover:bg-slate-50", row.profit > 0 && "bg-emerald-50/30")}>
                    <td className="p-3 font-mono text-xs">{row.accountNumber}</td>
                    <td className="p-3">{row.accountName}</td>
                    <td className="p-3 text-right">{formatIDR(row.balance)}</td>
                    <td className="p-3 text-right text-slate-500">{formatIDR(row.highWatermark)}</td>
                    <td className={cn("p-3 text-right font-semibold", row.profit > 0 ? "text-emerald-700" : "text-slate-400")}>
                      {formatIDR(row.profit)}
                    </td>
                    <td className="p-3">
                      {row.userId ? (
                        <span className="rounded bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">
                          {row.userFullName} ({row.userEmail})
                        </span>
                      ) : activeRow === row.accountNumber ? (
                        <UserPickerInline
                          query={searchQ}
                          onQueryChange={(q) => {
                            setSearchQ(q);
                            void searchUsers(q);
                          }}
                          results={userResults}
                          onPick={(u) => matchRow(row.accountNumber, u.id)}
                          searching={searching}
                          onCancel={() => {
                            setActiveRow(null);
                            setSearchQ("");
                            setUserResults([]);
                          }}
                        />
                      ) : (
                        <Button size="sm" variant="outline" className="rounded-xl" onClick={() => setActiveRow(row.accountNumber)}>
                          <Search className="mr-1 h-3 w-3" /> Match user
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}

TradingReportDetailPage.getLayout = withDashboardLayout("Detail laporan trading");

function UserPickerInline({
  query,
  onQueryChange,
  results,
  onPick,
  searching,
  onCancel,
}: {
  query: string;
  onQueryChange: (q: string) => void;
  results: UserOption[];
  onPick: (u: UserOption) => void;
  searching: boolean;
  onCancel: () => void;
}) {
  return (
    <div className="space-y-1">
      <input
        autoFocus
        type="text"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder="Cari email/nama (≥2 char)…"
        className="h-8 w-full rounded-xl border border-input bg-background px-2 text-xs"
      />
      {searching && <p className="text-xs text-slate-400">Mencari…</p>}
      {results.length > 0 && (
        <ul className="rounded-2xl border border-slate-200 bg-white text-xs shadow-sm">
          {results.map((u) => (
            <li key={u.id}>
              <button
                onClick={() => onPick(u)}
                className="block w-full px-2 py-1.5 text-left hover:bg-slate-50"
              >
                <div className="font-medium">{u.fullName}</div>
                <div className="text-slate-500">{u.email}</div>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button onClick={onCancel} className="text-xs text-slate-500 hover:text-slate-700">
        Batal
      </button>
    </div>
  );
}
