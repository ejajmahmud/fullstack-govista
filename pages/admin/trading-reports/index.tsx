import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Upload, FileSpreadsheet, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

type Item = {
  id: string;
  originalFilename: string;
  periodStart: string;
  periodEnd: string;
  rowCount: number;
  status: "parsed" | "applied" | "rejected";
  createdAt: string;
};

type Props = { email: string; name: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "system.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  return { props: { email: session.user.email ?? "", name: session.user.name ?? "" } };
};

export default function TradingReportsPage() {
  const router = useRouter();
  const [items, setItems] = useState<Item[] | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    setItems(null);
    const r = await fetch("/api/admin/trading-reports");
    const j = await r.json();
    setItems(j.ok ? j.data.items : []);
  };

  useEffect(() => {
    void load();
  }, []);

  const upload = async () => {
    setError(null);
    if (!periodStart || !periodEnd) {
      setError("Periode wajib diisi");
      return;
    }
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError("File Excel wajib dipilih");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("periodStart", periodStart);
      fd.append("periodEnd", periodEnd);
      const r = await fetch("/api/admin/trading-reports", { method: "POST", body: fd });
      const j = await r.json();
      if (!j.ok) {
        setError(j.error?.message ?? "Upload gagal");
        return;
      }
      router.push(`/admin/trading-reports/${j.data.reportId}`);
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Laporan trading</h2>
            <p className="mt-1 text-sm text-slate-500">
              Upload Excel laporan algo trader. Sistem akan parse + generate invoice draft setelah
              admin match akun ke user.
            </p>
          </div>
          <Button variant="clay" onClick={() => setShowUpload((v) => !v)}>
            <Upload className="mr-1 h-4 w-4" /> {showUpload ? "Tutup" : "Upload baru"}
          </Button>
        </div>

        {showUpload && (
          <section className="clay-sm space-y-4 bg-white p-6">
            <p className="text-sm text-slate-600">
              Format Excel: kolom <strong>account name</strong>, <strong>account number</strong>,{" "}
              <strong>balance</strong>, <strong>high watermark</strong> (sinonim: nama akun, nomor
              akun, saldo, hwm).
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ps">Periode mulai</Label>
                <Input id="ps" type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pe">Periode akhir</Label>
                <Input id="pe" type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>File Excel (.xlsx / .xls / .csv)</Label>
              <Input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" />
            </div>
            {error && <div className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" className="rounded-xl" onClick={() => setShowUpload(false)} disabled={uploading}>
                Batal
              </Button>
              <Button variant="clay" onClick={upload} disabled={uploading}>
                {uploading ? "Mengupload…" : "Upload + parse"}
              </Button>
            </div>
          </section>
        )}

        <div className="clay-sm overflow-hidden bg-white">
          {items === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Belum ada laporan. Klik <strong>Upload baru</strong>.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/admin/trading-reports/${r.id}`}
                    className="clay-press flex items-center gap-4 px-4 py-3 transition-colors hover:bg-slate-50"
                  >
                    <FileSpreadsheet className="h-6 w-6 text-emerald-600" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{r.originalFilename}</p>
                      <p className="text-xs text-slate-500">
                        Periode {new Date(r.periodStart).toLocaleDateString("id-ID")} –{" "}
                        {new Date(r.periodEnd).toLocaleDateString("id-ID")} · {r.rowCount} baris
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                        r.status === "parsed" && "bg-amber-50 text-amber-700 ring-amber-200",
                        r.status === "applied" && "bg-emerald-50 text-emerald-700 ring-emerald-200",
                        r.status === "rejected" && "bg-red-50 text-red-700 ring-red-200"
                      )}
                    >
                      {r.status}
                    </span>
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

TradingReportsPage.getLayout = withDashboardLayout("Laporan Trading");
