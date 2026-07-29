import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronRight, FileSpreadsheet } from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";
import { INVOICE_STATUSES, type InvoiceStatus } from "@/lib/db/types";

type Item = {
  id: string;
  invoiceNo: string;
  userEmail: string;
  userFullName: string;
  total: number;
  status: InvoiceStatus;
  createdAt: string;
  sentAt: string | null;
  paidAt: string | null;
  dueDate: string | null;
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

const STATUS_BADGE: Record<InvoiceStatus, string> = {
  draft: "bg-slate-100 text-slate-700 ring-slate-200",
  pending_approval: "bg-amber-50 text-amber-700 ring-amber-200",
  approved: "bg-blue-50 text-blue-700 ring-blue-200",
  sent: "bg-purple-50 text-purple-700 ring-purple-200",
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  cancelled: "bg-rose-50 text-rose-700 ring-rose-200",
  expired: "bg-slate-50 text-slate-500 ring-slate-200",
};

export default function AdminInvoicesPage() {
  const router = useRouter();
  const initialStatus = (router.query.status as InvoiceStatus | "all" | undefined) ?? "all";
  const [filter, setFilter] = useState<InvoiceStatus | "all">(initialStatus);
  const [items, setItems] = useState<Item[] | null>(null);

  useEffect(() => {
    setItems(null);
    const params = new URLSearchParams({ status: filter });
    fetch(`/api/admin/invoices?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => setItems(j.ok ? j.data.items : []));
  }, [filter]);

  return (
    <>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Invoice</h2>
            <p className="mt-1 text-sm text-slate-500">
              Generate invoice dari laporan trading di{" "}
              <Link href="/admin/trading-reports" className="font-medium text-ocean-600 underline">
                Laporan Trading
              </Link>
              .
            </p>
          </div>
          <Link href="/admin/trading-reports">
            <span className="clay-press inline-flex items-center rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm hover:bg-slate-50">
              <FileSpreadsheet className="mr-1 h-4 w-4" /> Laporan trading
            </span>
          </Link>
        </div>

        <div className="flex flex-wrap gap-2">
          {(["all", ...INVOICE_STATUSES] as Array<"all" | InvoiceStatus>).map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={cn(
                "rounded-xl border px-3 py-1.5 text-xs transition-colors",
                filter === s
                  ? "border-ocean-600 bg-ocean-50 text-ocean-700"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              )}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="clay-sm overflow-hidden bg-white">
          {items === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">Tidak ada invoice.</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((inv) => (
                <li key={inv.id}>
                  <Link
                    href={`/admin/invoices/${inv.id}`}
                    className="clay-press flex items-center gap-4 px-4 py-3 transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-sm font-semibold text-slate-900">{inv.invoiceNo}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {inv.userFullName} · {inv.userEmail}
                      </p>
                      <p className="text-xs text-slate-400">
                        {new Date(inv.createdAt).toLocaleString("id-ID")}
                        {inv.dueDate && ` · jatuh tempo ${new Date(inv.dueDate).toLocaleDateString("id-ID")}`}
                      </p>
                    </div>
                    <span className="shrink-0 text-base font-semibold text-slate-900">{formatIDR(inv.total)}</span>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                        STATUS_BADGE[inv.status]
                      )}
                    >
                      {inv.status}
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

AdminInvoicesPage.getLayout = withDashboardLayout("Invoice");
