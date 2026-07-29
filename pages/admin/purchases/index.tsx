import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Reveal } from "@/components/ui/Reveal";
import { Receipt, Clock } from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";
import type { PurchaseStatus, PaymentMethod } from "@/lib/db/types";

type Item = {
  id: string;
  purchaseNo: string;
  packageName: string;
  amount: number;
  status: PurchaseStatus;
  paymentMethod: PaymentMethod;
  proofUploadedAt: string | null;
  createdAt: string;
  paidAt: string | null;
  user: { id: string; fullName: string; email: string; phone: string } | null;
};

type Props = { email: string; name: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "purchases.review")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
    },
  };
};

type StatusFilter = "awaiting_review" | "paid" | "failed" | "pending" | "all";

const STATUS_LABEL: Record<PurchaseStatus, { label: string; cn: string }> = {
  awaiting_signature: { label: "Menunggu TTD", cn: "bg-violet-50 text-violet-700 ring-violet-200" },
  pending: { label: "Menunggu pembayaran", cn: "bg-amber-50 text-amber-700 ring-amber-200" },
  awaiting_review: { label: "Menunggu review", cn: "bg-ocean-50 text-ocean-700 ring-ocean-200" },
  paid: { label: "Lunas", cn: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  failed: { label: "Gagal", cn: "bg-red-50 text-red-700 ring-red-200" },
  expired: { label: "Kadaluarsa", cn: "bg-slate-50 text-slate-500 ring-slate-200" },
  refunded: { label: "Dikembalikan", cn: "bg-blue-50 text-blue-700 ring-blue-200" },
};

const METHOD_LABEL: Record<PaymentMethod, string> = {
  flip: "Flip",
  manual_transfer: "Manual transfer",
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

export default function AdminPurchasesList() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("awaiting_review");
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    setItems(null);
    const params = new URLSearchParams();
    params.set("status", statusFilter);
    if (q.trim()) params.set("q", q.trim());
    const res = await fetch(`/api/admin/purchases?${params.toString()}`);
    const j = await res.json();
    setItems(j.ok ? j.data.items : []);
  }, [statusFilter, q]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <div className="mx-auto max-w-5xl space-y-6">
        <Reveal>
          <p className="eyebrow">Admin · Transaksi</p>
          <h2 className="mt-2 text-display-sm text-navy-900">Review pembelian</h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Verifikasi pembayaran transfer manual + lihat seluruh transaksi pembelian.
          </p>
        </Reveal>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-0.5">
            {(["awaiting_review", "pending", "paid", "failed", "all"] as StatusFilter[]).map(
              (s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={cn(
                    "rounded-xl px-3 py-1 text-xs font-medium",
                    statusFilter === s ? "bg-ocean-100 text-ocean-900" : "text-slate-600"
                  )}
                >
                  {s === "all" ? "Semua" : STATUS_LABEL[s as PurchaseStatus].label}
                </button>
              )
            )}
          </div>
          <Input
            placeholder="Cari No. pesanan / email / nama…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="max-w-xs"
          />
        </div>

        <Card variant="glass" className="overflow-hidden p-0">
          {items === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-12 text-center">
              <Receipt className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm text-slate-500">Tidak ada pembelian sesuai filter.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((p) => {
                const cfg = STATUS_LABEL[p.status];
                return (
                  <li key={p.id}>
                    <Link
                      href={`/admin/purchases/${p.id}`}
                      className="clay-press flex items-center gap-4 px-4 py-3 hover:bg-slate-50"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-medium text-slate-900">
                            {p.packageName}
                          </p>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                            {METHOD_LABEL[p.paymentMethod]}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {p.purchaseNo} · {formatDate(p.createdAt)}
                        </p>
                        {p.user && (
                          <p className="mt-0.5 text-xs text-slate-500">
                            {p.user.fullName} · {p.user.email}
                          </p>
                        )}
                        {p.status === "awaiting_review" && p.proofUploadedAt && (
                          <p className="mt-1 inline-flex items-center gap-1 text-xs text-ocean-700">
                            <Clock className="h-3 w-3" />
                            Bukti diupload {formatDate(p.proofUploadedAt)}
                          </p>
                        )}
                      </div>
                      <p className="shrink-0 text-sm font-semibold text-slate-900">
                        {formatIDR(p.amount)}
                      </p>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                          cfg.cn
                        )}
                      >
                        {cfg.label}
                      </span>
                    </Link>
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

AdminPurchasesList.getLayout = withDashboardLayout("Review pembelian");
