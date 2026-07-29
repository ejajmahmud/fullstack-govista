import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/ui/Reveal";
import { ArrowLeft, ExternalLink, FileText } from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";
import type { UserRole, InvoiceStatus } from "@/lib/db/types";

type Detail = {
  id: string;
  invoiceNo: string;
  periodStart: string;
  periodEnd: string;
  lineItems: Array<{ description: string; amount: number }>;
  subtotal: number;
  taxes: { ppnPct: number; ppnAmount: number; pphPct: number; pphAmount: number };
  total: number;
  status: InvoiceStatus;
  sentAt: string | null;
  paidAt: string | null;
  dueDate: string | null;
  paymentUrl: string | null;
  pdfFileKey: string | null;
};

type Props = { email: string; name: string; role: UserRole; invoiceId: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await requireLiveStatus(ctx, "dashboard.read");
  if ("redirect" in result) return result;
  if (result.user.role === "super_admin") return { redirect: { destination: "/admin", permanent: false } };
  const invoiceId = ctx.params?.id;
  if (typeof invoiceId !== "string") return { notFound: true };
  return {
    props: {
      email: result.user.email,
      name: result.user.name,
      role: result.user.role,
      invoiceId,
    },
  };
};

const STATUS_LABEL: Record<InvoiceStatus, string> = {
  draft: "Draft",
  pending_approval: "Menunggu approval",
  approved: "Disetujui",
  sent: "Menunggu pembayaran",
  paid: "Lunas",
  cancelled: "Dibatalkan",
  expired: "Kadaluarsa",
};

export default function UserInvoiceDetailPage(props: Props) {
  const [detail, setDetail] = useState<Detail | null>(null);

  useEffect(() => {
    fetch(`/api/invoices/${props.invoiceId}`)
      .then((r) => r.json())
      .then((j) => setDetail(j.ok ? j.data : null));
  }, [props.invoiceId]);

  if (detail === null) {
    return (
      <>
        <div className="mx-auto max-w-3xl">
          <Skeleton className="h-96 w-full" />
        </div>
      </>
    );
  }

  const canPay = detail.status === "sent" && detail.paymentUrl;

  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href="/dashboard/invoices"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali
        </Link>

        <Reveal className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow text-accent2-600">Invoice</p>
            <h2 className="mt-1 font-mono text-display-sm text-navy-900">{detail.invoiceNo}</h2>
          </div>
          <span
            className={cn(
              "rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset",
              detail.status === "paid" && "bg-emerald-50 text-emerald-700 ring-emerald-200",
              detail.status === "sent" && "bg-purple-50 text-purple-700 ring-purple-200",
              !["paid", "sent"].includes(detail.status) && "bg-slate-100 text-slate-700 ring-slate-200"
            )}
          >
            {STATUS_LABEL[detail.status]}
          </span>
        </Reveal>

        {canPay && (
          <Reveal index={1}>
            <Card variant="glass" className="flex flex-wrap items-center justify-between gap-4 border-accent2-200 p-5">
              <div>
                <p className="text-sm text-accent2-800">Total tagihan</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-navy-900">{formatIDR(detail.total)}</p>
                {detail.dueDate && (
                  <p className="mt-1 text-xs text-red-700">
                    Jatuh tempo {new Date(detail.dueDate).toLocaleString("id-ID")}
                  </p>
                )}
              </div>
              <a href={detail.paymentUrl!} target="_blank" rel="noreferrer">
                <Button variant="clay" size="lg">
                  Bayar sekarang <ExternalLink className="ml-2 h-4 w-4" />
                </Button>
              </a>
            </Card>
          </Reveal>
        )}

        <Reveal index={2} inView>
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-e1">
          <p className="eyebrow text-slate-400">Periode</p>
          <p className="mt-1 font-medium text-navy-900">
            {new Date(detail.periodStart).toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}
            {" – "}
            {new Date(detail.periodEnd).toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}
          </p>
        </section>
        </Reveal>

        <Reveal index={3} inView>
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-e1">
          <h3 className="text-base font-semibold text-navy-900">Rincian</h3>
          <table className="mt-4 w-full text-sm">
            <tbody className="divide-y divide-zinc-100">
              {detail.lineItems.map((li, i) => (
                <tr key={i}>
                  <td className="py-2 text-slate-700">{li.description}</td>
                  <td className="py-2 text-right font-mono font-medium tabular-nums">{formatIDR(li.amount)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-zinc-200">
                <td className="py-2 text-slate-500">Subtotal</td>
                <td className="py-2 text-right font-mono tabular-nums">{formatIDR(detail.subtotal)}</td>
              </tr>
              <tr>
                <td className="py-2 text-slate-500">PPN {detail.taxes.ppnPct}%</td>
                <td className="py-2 text-right font-mono tabular-nums">+ {formatIDR(detail.taxes.ppnAmount)}</td>
              </tr>
              <tr>
                <td className="py-2 text-slate-500">PPh {detail.taxes.pphPct}% (final)</td>
                <td className="py-2 text-right font-mono tabular-nums">− {formatIDR(detail.taxes.pphAmount)}</td>
              </tr>
              <tr className="border-t border-zinc-200">
                <td className="py-2 font-bold text-navy-900">TOTAL</td>
                <td className="py-2 text-right font-mono text-lg font-bold tabular-nums text-navy-900">{formatIDR(detail.total)}</td>
              </tr>
            </tbody>
          </table>
        </section>
        </Reveal>

        {detail.pdfFileKey && (
          <a href={`/api/files/${detail.pdfFileKey}`} target="_blank" rel="noreferrer">
            <Button variant="outline" className="w-full rounded-xl">
              <FileText className="mr-2 h-4 w-4" /> Unduh invoice PDF
            </Button>
          </a>
        )}
      </div>
    </>
  );
}

UserInvoiceDetailPage.getLayout = withDashboardLayout("Detail Invoice");
