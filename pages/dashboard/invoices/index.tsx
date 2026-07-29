import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal } from "@/components/ui/Reveal";
import { ChevronRight, Receipt, ExternalLink } from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";
import type { UserRole, InvoiceStatus } from "@/lib/db/types";

type Item = {
  id: string;
  invoiceNo: string;
  total: number;
  status: InvoiceStatus;
  sentAt: string | null;
  paidAt: string | null;
  dueDate: string | null;
  paymentUrl: string | null;
};

type Props = { email: string; name: string; role: UserRole };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await requireLiveStatus(ctx, "dashboard.read");
  if ("redirect" in result) return result;
  if (result.user.role === "super_admin") return { redirect: { destination: "/admin", permanent: false } };
  return {
    props: { email: result.user.email, name: result.user.name, role: result.user.role },
  };
};

const STATUS_BADGE: Record<InvoiceStatus, { label: string; cn: string }> = {
  draft: { label: "Draft", cn: "bg-slate-100 text-slate-700 ring-slate-200" },
  pending_approval: { label: "Menunggu approval", cn: "bg-amber-50 text-amber-700 ring-amber-200" },
  approved: { label: "Disetujui", cn: "bg-blue-50 text-blue-700 ring-blue-200" },
  sent: { label: "Menunggu bayar", cn: "bg-purple-50 text-purple-700 ring-purple-200" },
  paid: { label: "Lunas", cn: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  cancelled: { label: "Dibatalkan", cn: "bg-rose-50 text-rose-700 ring-rose-200" },
  expired: { label: "Kadaluarsa", cn: "bg-slate-50 text-slate-500 ring-slate-200" },
};

export default function UserInvoicesPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  useEffect(() => {
    fetch("/api/invoices")
      .then((r) => r.json())
      .then((j) => setItems(j.ok ? j.data.items : []));
  }, []);

  return (
    <>
      <div className="mx-auto max-w-5xl space-y-6">
        <Reveal>
          <p className="eyebrow text-accent2-600">Tagihan</p>
          <h2 className="mt-1 text-display-sm text-navy-900">Invoice &amp; tagihan</h2>
          <p className="mt-2 text-sm text-slate-500">
            Tagihan performance fee dari layanan advisory Anda.
          </p>
        </Reveal>

        <Card className="overflow-hidden p-0">
          {items === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-12 text-center">
              <Receipt className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm text-slate-500">Belum ada invoice.</p>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {items.map((inv, i) => {
                const cfg = STATUS_BADGE[inv.status];
                const canPay = inv.status === "sent" && inv.paymentUrl;
                return (
                  <li key={inv.id}>
                    <Reveal index={i} inView className="group flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-accent2-50/40">
                      <Link href={`/dashboard/invoices/${inv.id}`} className="min-w-0 flex-1">
                        <p className="font-mono text-sm font-semibold text-navy-900">{inv.invoiceNo}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {inv.dueDate
                            ? `Jatuh tempo ${new Date(inv.dueDate).toLocaleDateString("id-ID")}`
                            : new Date(inv.sentAt ?? inv.paidAt ?? Date.now()).toLocaleDateString("id-ID")}
                        </p>
                      </Link>
                      <span className="font-mono text-sm font-semibold tabular-nums text-navy-900">{formatIDR(inv.total)}</span>
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                          cfg.cn
                        )}
                      >
                        {cfg.label}
                      </span>
                      {canPay && (
                        <a
                          href={inv.paymentUrl!}
                          className="inline-flex items-center gap-1 rounded-xl border border-accent2-300 bg-accent2-50 px-3 py-1.5 text-xs font-medium text-accent2-700 transition-colors hover:bg-accent2-100"
                        >
                          Bayar <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      <Link href={`/dashboard/invoices/${inv.id}`}>
                        <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-accent2-600" />
                      </Link>
                    </Reveal>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

UserInvoicesPage.getLayout = withDashboardLayout("Invoice");
