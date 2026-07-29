import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal } from "@/components/ui/Reveal";
import { Receipt, ChevronRight, Ticket } from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";
import type { PurchaseStatus, PaymentMethod, UserRole } from "@/lib/db/types";

type Item = {
  id: string;
  purchaseNo: string;
  packageName: string;
  packageType: string;
  amount: number;
  originalAmount?: number | null;
  voucherCode?: string | null;
  discountAmount?: number | null;
  status: PurchaseStatus;
  paymentMethod: PaymentMethod;
  paymentUrl: string | null;
  signingUrl: string | null;
  agreementSignedAt: string | null;
  paidAt: string | null;
  expiresAt: string;
  createdAt: string;
  manualProofUploaded: boolean;
  manualRejectionReason: string | null;
};

type Props = { email: string; name: string; role: UserRole; justSuccess: boolean };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await requireLiveStatus(ctx, "dashboard.read");
  if ("redirect" in result) return result;
  if (result.user.role === "super_admin") {
    return { redirect: { destination: "/admin", permanent: false } };
  }
  return {
    props: {
      email: result.user.email,
      name: result.user.name,
      role: result.user.role,
      justSuccess: typeof ctx.query.success === "string",
    },
  };
};

const STATUS_BADGE: Record<PurchaseStatus, { label: string; cn: string }> = {
  awaiting_signature: { label: "Menunggu tanda tangan", cn: "bg-violet-50 text-violet-700 ring-violet-200" },
  pending: { label: "Menunggu pembayaran", cn: "bg-amber-50 text-amber-700 ring-amber-200" },
  awaiting_review: { label: "Menunggu verifikasi admin", cn: "bg-ocean-50 text-ocean-700 ring-ocean-200" },
  paid: { label: "Lunas", cn: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  failed: { label: "Gagal", cn: "bg-red-50 text-red-700 ring-red-200" },
  expired: { label: "Kadaluarsa", cn: "bg-slate-50 text-slate-500 ring-slate-200" },
  refunded: { label: "Dikembalikan", cn: "bg-blue-50 text-blue-700 ring-blue-200" },
};

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function PurchasesPage(props: Props) {
  const [items, setItems] = useState<Item[] | null>(null);

  useEffect(() => {
    let aborted = false;
    fetch("/api/purchases")
      .then((r) => r.json())
      .then((j) => {
        if (aborted) return;
        setItems(j.ok ? j.data.items : []);
      });
    return () => {
      aborted = true;
    };
  }, []);

  return (
    <>
      <div className="mx-auto max-w-5xl space-y-6">
        <Reveal>
          <p className="eyebrow text-accent2-600">Transaksi</p>
          <h2 className="mt-1 text-display-sm text-navy-900">Riwayat pembelian</h2>
          <p className="mt-2 text-sm text-slate-500">
            Semua transaksi pembelian paket Anda.
          </p>
        </Reveal>

        {props.justSuccess && (
          <Reveal index={1}>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 shadow-e1">
              Pembayaran berhasil. Langganan Anda sudah aktif —{" "}
              <Link href="/dashboard/subscriptions" className="font-medium underline">
                lihat langganan
              </Link>
              .
            </div>
          </Reveal>
        )}

        <Card className="overflow-hidden p-0">
          {items === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-12 text-center">
              <Receipt className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm text-slate-500">Belum ada pembelian.</p>
              <Link
                href="/dashboard/products"
                className="mt-2 inline-block text-sm font-medium text-accent2-600 hover:underline"
              >
                Lihat katalog →
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {items.map((p, i) => {
                const cfg = STATUS_BADGE[p.status];
                const hasVoucher =
                  !!p.voucherCode && !!p.originalAmount && p.originalAmount > p.amount;
                return (
                  <li key={p.id}>
                    <Reveal index={i} inView>
                    <Link
                      href={`/dashboard/purchases/${p.id}`}
                      className="group flex items-center gap-4 px-4 py-3 transition-colors hover:bg-accent2-50/40"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {p.packageName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {p.purchaseNo} · {formatDate(p.createdAt)}
                          {p.paidAt && ` · Dibayar ${formatDate(p.paidAt)}`}
                        </p>
                        <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                          {hasVoucher && (
                            <span className="font-mono text-xs text-slate-400 line-through tabular-nums">
                              {formatIDR(p.originalAmount!)}
                            </span>
                          )}
                          <span
                            className={cn(
                              "font-mono text-sm font-semibold tabular-nums",
                              hasVoucher ? "text-emerald-600" : "text-navy-900"
                            )}
                          >
                            {formatIDR(p.amount)}
                          </span>
                          {hasVoucher && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                              <Ticket className="h-2.5 w-2.5" />
                              {p.voucherCode}
                            </span>
                          )}
                        </div>
                        {p.status === "failed" && p.manualRejectionReason && (
                          <p className="mt-1 text-xs text-rose-700">
                            Ditolak: {p.manualRejectionReason}
                          </p>
                        )}
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                          cfg.cn
                        )}
                      >
                        {cfg.label}
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-accent2-600" />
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

PurchasesPage.getLayout = withDashboardLayout("Riwayat pembelian");
