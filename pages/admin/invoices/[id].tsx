import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Check, Send, X, FileText, ExternalLink } from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";
import type { InvoiceStatus } from "@/lib/db/types";

type Detail = {
  id: string;
  invoiceNo: string;
  user: { id: string; email: string; fullName: string; phone: string; npwp: string | null };
  periodStart: string;
  periodEnd: string;
  lineItems: Array<{ description: string; amount: number }>;
  subtotal: number;
  taxes: { ppnPct: number; ppnAmount: number; pphPct: number; pphAmount: number };
  total: number;
  status: InvoiceStatus;
  approvedAt: string | null;
  sentAt: string | null;
  paidAt: string | null;
  dueDate: string | null;
  pdfFileKey: string | null;
  flip: { paymentUrl?: string; billId?: string } | null;
  tradingAccountNumber: string | null;
};

type Props = { email: string; name: string; invoiceId: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "system.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  const invoiceId = ctx.params?.id;
  if (typeof invoiceId !== "string") return { notFound: true };
  return { props: { email: session.user.email ?? "", name: session.user.name ?? "", invoiceId } };
};

const STATUS_BADGE: Record<InvoiceStatus, string> = {
  draft: "bg-slate-100 text-slate-700 ring-slate-200",
  pending_approval: "bg-amber-50 text-amber-700 ring-amber-200",
  approved: "bg-blue-50 text-blue-700 ring-blue-200",
  sent: "bg-purple-50 text-purple-700 ring-purple-200",
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  cancelled: "bg-rose-50 text-rose-700 ring-rose-200",
  expired: "bg-slate-50 text-slate-500 ring-slate-200",
};

export default function AdminInvoiceDetailPage(props: Props) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setDetail(null);
    const r = await fetch(`/api/admin/invoices/${props.invoiceId}`);
    const j = await r.json();
    if (j.ok) setDetail(j.data);
  }, [props.invoiceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const action = async (kind: "approve" | "send", body?: unknown) => {
    if (!detail) return;
    setError(null);
    setWorking(kind);
    try {
      const r = await fetch(`/api/admin/invoices/${detail.id}/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const j = await r.json();
      if (!j.ok) {
        setError(j.error?.message ?? "Gagal");
        return;
      }
      await load();
    } finally {
      setWorking(null);
    }
  };

  const cancel = async () => {
    const reason = prompt("Alasan pembatalan invoice ini?");
    if (!reason) return;
    setWorking("cancel");
    try {
      const r = await fetch(`/api/admin/invoices/${props.invoiceId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const j = await r.json();
      if (!j.ok) {
        setError(j.error?.message ?? "Gagal");
        return;
      }
      await load();
    } finally {
      setWorking(null);
    }
  };

  if (detail === null) {
    return (
      <>
        <div className="mx-auto max-w-4xl">
          <Skeleton className="h-96 w-full" />
        </div>
      </>
    );
  }

  return (
    <>
      <div className="mx-auto max-w-4xl space-y-6">
        <Link
          href="/admin/invoices"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali
        </Link>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-mono text-2xl font-bold tracking-tight text-slate-900">{detail.invoiceNo}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {detail.user.fullName} · {detail.user.email}
            </p>
          </div>
          <span
            className={cn(
              "shrink-0 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset",
              STATUS_BADGE[detail.status]
            )}
          >
            {detail.status}
          </span>
        </div>

        {error && <div className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

        {/* Actions */}
        <section className="clay-sm flex flex-wrap gap-2 bg-white p-4">
          {detail.status === "draft" && (
            <Button onClick={() => action("approve")} disabled={!!working} className="rounded-xl bg-emerald-600 hover:bg-emerald-700">
              <Check className="mr-1 h-4 w-4" /> {working === "approve" ? "…" : "Approve"}
            </Button>
          )}
          {detail.status === "pending_approval" && (
            <Button onClick={() => action("approve")} disabled={!!working} className="rounded-xl bg-emerald-600 hover:bg-emerald-700">
              <Check className="mr-1 h-4 w-4" /> {working === "approve" ? "…" : "Approve"}
            </Button>
          )}
          {detail.status === "approved" && (
            <Button variant="clay" onClick={() => action("send")} disabled={!!working}>
              <Send className="mr-1 h-4 w-4" /> {working === "send" ? "Sending…" : "Send to user"}
            </Button>
          )}
          {detail.status !== "paid" && detail.status !== "cancelled" && (
            <Button variant="destructive" className="rounded-xl" onClick={cancel} disabled={!!working}>
              <X className="mr-1 h-4 w-4" /> Cancel
            </Button>
          )}
          {detail.pdfFileKey && (
            <a href={`/api/files/${detail.pdfFileKey}`} target="_blank" rel="noreferrer">
              <Button variant="outline" className="rounded-xl">
                <FileText className="mr-1 h-4 w-4" /> Lihat PDF
              </Button>
            </a>
          )}
          {detail.flip?.paymentUrl && (
            <a href={detail.flip.paymentUrl} target="_blank" rel="noreferrer">
              <Button variant="outline" className="rounded-xl">
                <ExternalLink className="mr-1 h-4 w-4" /> Halaman bayar
              </Button>
            </a>
          )}
        </section>

        {/* Meta */}
        <section className="clay-sm bg-white p-6">
          <h3 className="text-base font-semibold text-slate-900">Meta</h3>
          <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <Field label="Periode" value={`${new Date(detail.periodStart).toLocaleDateString("id-ID")} – ${new Date(detail.periodEnd).toLocaleDateString("id-ID")}`} />
            {detail.tradingAccountNumber && <Field label="Akun trading" value={detail.tradingAccountNumber} />}
            {detail.user.npwp && <Field label="NPWP" value={detail.user.npwp} />}
            {detail.approvedAt && <Field label="Approved" value={new Date(detail.approvedAt).toLocaleString("id-ID")} />}
            {detail.sentAt && <Field label="Sent" value={new Date(detail.sentAt).toLocaleString("id-ID")} />}
            {detail.dueDate && <Field label="Jatuh tempo" value={new Date(detail.dueDate).toLocaleString("id-ID")} />}
            {detail.paidAt && <Field label="Paid" value={new Date(detail.paidAt).toLocaleString("id-ID")} />}
          </dl>
        </section>

        {/* Line items */}
        <section className="clay-sm bg-white p-6">
          <h3 className="text-base font-semibold text-slate-900">Rincian</h3>
          <table className="mt-4 w-full text-sm">
            <tbody className="divide-y divide-slate-100">
              {detail.lineItems.map((li, i) => (
                <tr key={i}>
                  <td className="py-2 text-slate-700">{li.description}</td>
                  <td className="py-2 text-right font-medium">{formatIDR(li.amount)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-slate-200">
                <td className="py-2 text-slate-500">Subtotal</td>
                <td className="py-2 text-right">{formatIDR(detail.subtotal)}</td>
              </tr>
              <tr>
                <td className="py-2 text-slate-500">PPN {detail.taxes.ppnPct}%</td>
                <td className="py-2 text-right">+ {formatIDR(detail.taxes.ppnAmount)}</td>
              </tr>
              <tr>
                <td className="py-2 text-slate-500">PPh {detail.taxes.pphPct}% (final)</td>
                <td className="py-2 text-right">− {formatIDR(detail.taxes.pphAmount)}</td>
              </tr>
              <tr className="border-t border-slate-200">
                <td className="py-2 font-bold">TOTAL</td>
                <td className="py-2 text-right text-lg font-bold">{formatIDR(detail.total)}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}

AdminInvoiceDetailPage.getLayout = withDashboardLayout("Detail invoice");

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-slate-400">{label}</dt>
      <dd className="mt-0.5 font-medium text-slate-900">{value}</dd>
    </div>
  );
}
