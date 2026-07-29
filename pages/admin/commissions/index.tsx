import { useEffect, useRef, useState } from "react";
import type { GetServerSideProps } from "next";
import { useRouter } from "next/router";
import { CheckCircle2, Paperclip, ExternalLink } from "lucide-react";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useConfirm } from "@/components/ui/confirm-dialog";
import toast from "react-hot-toast";

type Status = "pending" | "approved" | "paid" | "cancelled";
type Row = {
  id: string;
  beneficiaryType: "developer" | "head_coordinator";
  beneficiaryName: string;
  buyerName: string;
  packageName: string;
  pct: number;
  baseAmount: number;
  amount: number;
  status: Status;
  createdAt: string;
  paidAt: string | null;
  paymentRef: string | null;
  paymentProofKey: string | null;
};

const STATUS_TABS = ["unpaid", "paid", "cancelled", "all"] as const;
type Tab = (typeof STATUS_TABS)[number];
const TAB_LABEL: Record<Tab, string> = {
  unpaid: "Belum dibayar",
  paid: "Sudah dibayar",
  cancelled: "Batal",
  all: "Semua",
};

function statusBadge(status: Status) {
  if (status === "paid") return { label: "Sudah dibayar", variant: "success" as const };
  if (status === "cancelled") return { label: "Batal", variant: "danger" as const };
  return { label: "Belum dibayar", variant: "warning" as const };
}

const idr = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "commissions.manage");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName } };
};

function CommissionsPage() {
  const router = useRouter();
  const confirm = useConfirm();
  const [status, setStatus] = useState<Tab>("unpaid");
  const [rows, setRows] = useState<Row[] | null>(null);

  const [payTarget, setPayTarget] = useState<Row | null>(null);
  const [resi, setResi] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const q = router.query.status;
    if (typeof q === "string" && (STATUS_TABS as readonly string[]).includes(q)) {
      setStatus(q as Tab);
    }
  }, [router.query.status]);

  const load = () => {
    setRows(null);
    fetch(`/api/admin/commissions?status=${status}&beneficiaryType=all`)
      .then((r) => r.json())
      .then((j) => setRows(j.ok ? (j.data.items as Row[]) : []));
  };

  useEffect(load, [status]);

  const openPay = (row: Row) => {
    setPayTarget(row);
    setResi("");
    if (fileRef.current) fileRef.current.value = "";
  };

  const submitPay = async () => {
    if (!payTarget) return;
    if (!resi.trim()) {
      toast.error("Nomor resi/referensi wajib diisi");
      return;
    }
    setSubmitting(true);
    const fd = new FormData();
    fd.append("paymentRef", resi.trim());
    const file = fileRef.current?.files?.[0];
    if (file) fd.append("proof", file);
    try {
      const res = await fetch(`/api/admin/commissions/${payTarget.id}/mark-paid`, {
        method: "POST",
        body: fd,
      });
      const j = await res.json();
      if (j.ok) {
        toast.success("Komisi ditandai dibayar");
        setPayTarget(null);
        load();
      } else {
        toast.error(j.error?.message ?? "Gagal menyimpan");
      }
    } catch {
      toast.error("Gagal menyimpan");
    } finally {
      setSubmitting(false);
    }
  };

  const cancel = async (row: Row) => {
    const ok = await confirm({
      title: "Batalkan komisi?",
      description: "Komisi ini tidak akan dihitung sebagai kewajiban. Tindakan ini tidak bisa dikembalikan.",
      confirmLabel: "Batalkan komisi",
    });
    if (!ok) return;
    const reason = window.prompt("Alasan pembatalan:");
    if (!reason) return;
    const res = await fetch(`/api/admin/commissions/${row.id}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    const j = await res.json();
    if (j.ok) {
      toast.success("Komisi dibatalkan");
      load();
    } else {
      toast.error(j.error?.message ?? "Gagal");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-navy-900">Komisi</h1>
        <p className="text-xs text-slate-500">
          Komisi otomatis tercatat saat pembelian lunas. Tandai <b>Sudah dibayar</b> setelah transfer ke penerima.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter status komisi">
        {STATUS_TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={status === t}
            onClick={() => setStatus(t)}
            className={`cursor-pointer rounded-xl px-3 py-1.5 text-sm font-medium transition ${
              status === t ? "clay-navy text-white" : "bg-white/70 text-slate-600 hover:text-navy-900"
            }`}
          >
            {TAB_LABEL[t]}
          </button>
        ))}
      </div>

      <Card variant="glass" className="overflow-x-auto p-0">
        {rows === null ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">Tidak ada komisi pada status ini.</p>
        ) : (
          <table className="w-full min-w-[900px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Pembeli</th>
                <th className="px-4 py-3">Paket</th>
                <th className="px-4 py-3">Pihak</th>
                <th className="px-4 py-3 text-right">%</th>
                <th className="px-4 py-3 text-right">Dasar (nett)</th>
                <th className="px-4 py-3 text-right">Nominal</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Resi / Bukti</th>
                <th className="px-4 py-3">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const b = statusBadge(r.status);
                const unpaid = r.status === "pending" || r.status === "approved";
                return (
                  <tr key={r.id} className="border-t border-white/60 align-top">
                    <td className="px-4 py-3 text-slate-500">{new Date(r.createdAt).toLocaleDateString("id-ID")}</td>
                    <td className="px-4 py-3">{r.buyerName}</td>
                    <td className="px-4 py-3">{r.packageName}</td>
                    <td className="px-4 py-3">
                      <Badge variant={r.beneficiaryType === "developer" ? "violet" : "info"}>
                        {r.beneficiaryType === "developer" ? "Developer" : r.beneficiaryName}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{r.pct}%</td>
                    <td className="px-4 py-3 text-right tabular-nums">{idr(r.baseAmount)}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{idr(r.amount)}</td>
                    <td className="px-4 py-3">
                      <Badge variant={b.variant}>{b.label}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      {r.status === "paid" ? (
                        <div className="space-y-0.5 text-xs text-slate-600">
                          <div>{r.paymentRef || "—"}</div>
                          {r.paymentProofKey && (
                            <a
                              href={`/api/files/${r.paymentProofKey}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-accent2-700 hover:underline"
                            >
                              <Paperclip className="h-3 w-3" /> Lihat bukti <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1.5">
                        {unpaid && (
                          <Button size="sm" variant="clay" onClick={() => openPay(r)}>
                            <CheckCircle2 className="mr-1 h-4 w-4" /> Tandai dibayar
                          </Button>
                        )}
                        {unpaid && (
                          <Button size="sm" variant="ghost" onClick={() => cancel(r)}>
                            Batal
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      <Dialog open={payTarget !== null} onOpenChange={(o) => !o && setPayTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Tandai komisi dibayar</DialogTitle>
            <DialogDescription>
              {payTarget && (
                <>
                  {payTarget.beneficiaryType === "developer" ? "Developer" : payTarget.beneficiaryName} ·{" "}
                  <b>{idr(payTarget.amount)}</b> · {payTarget.packageName}
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="resi">
                Nomor resi / referensi transfer <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="resi"
                value={resi}
                onChange={(e) => setResi(e.target.value)}
                placeholder="mis. TRX-20260725-001 / no. referensi bank"
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="proof">Bukti transfer (opsional)</Label>
              <input
                ref={fileRef}
                id="proof"
                type="file"
                accept="image/jpeg,image/png,application/pdf"
                className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-navy-900 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-white hover:file:brightness-110"
              />
              <p className="text-xs text-slate-400">JPG, PNG, atau PDF · maks 5MB.</p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setPayTarget(null)} disabled={submitting}>
              Batal
            </Button>
            <Button variant="clay" onClick={submitPay} disabled={submitting || !resi.trim()}>
              {submitting ? "Menyimpan…" : "Simpan & tandai dibayar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

CommissionsPage.getLayout = withDashboardLayout("Komisi");
export default CommissionsPage;
