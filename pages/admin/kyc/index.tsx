import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

type QueueItem = {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  status: "pending_kyc_review" | "active" | "kyc_rejected";
  kycSubmittedAt: string | null;
  kycReviewedAt: string | null;
  riskCategory: "conservative" | "moderate" | "aggressive" | null;
};

type Filter = "pending_kyc_review" | "active" | "kyc_rejected" | "all";

type Props = { email: string; name: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "kyc.review")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  return {
    props: { email: session.user.email ?? "", name: session.user.name ?? "" },
  };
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

const STATUS_BADGE: Record<QueueItem["status"], { label: string; className: string }> = {
  pending_kyc_review: { label: "Menunggu", className: "bg-amber-50 text-amber-700 ring-amber-200" },
  active: { label: "Aktif", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  kyc_rejected: { label: "Ditolak", className: "bg-red-50 text-red-700 ring-red-200" },
};

export default function AdminKycQueuePage() {
  const [filter, setFilter] = useState<Filter>("pending_kyc_review");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<QueueItem[] | null>(null);

  useEffect(() => {
    setItems(null);
    const params = new URLSearchParams({ status: filter });
    if (q.trim()) params.set("q", q.trim());
    const url = `/api/admin/kyc?${params.toString()}`;
    let aborted = false;
    fetch(url)
      .then((r) => r.json())
      .then((j) => {
        if (aborted) return;
        if (j.ok) setItems(j.data.items);
        else setItems([]);
      });
    return () => {
      aborted = true;
    };
  }, [filter, q]);

  const filterTabs: { key: Filter; label: string }[] = [
    { key: "pending_kyc_review", label: "Menunggu review" },
    { key: "kyc_rejected", label: "Ditolak" },
    { key: "active", label: "Aktif" },
    { key: "all", label: "Semua" },
  ];

  return (
    <>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Antrian KYC</h2>
          <p className="mt-1 text-sm text-slate-500">
            Review dokumen yang dikirim user. Diurutkan dari yang paling lama menunggu.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {filterTabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setFilter(t.key)}
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-sm transition-colors",
                  filter === t.key
                    ? "border-ocean-600 bg-ocean-50 text-ocean-700"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <Input
            placeholder="Cari email atau nama…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="sm:max-w-xs"
          />
        </div>

        <Card variant="glass" className="overflow-hidden p-0">
          {items === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Tidak ada user dengan filter ini.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((u) => (
                <li key={u.id}>
                  <Link
                    href={`/admin/kyc/${u.id}`}
                    className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {u.fullName}{" "}
                        <span className="font-normal text-slate-400">· {u.email}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Submitted: {formatDate(u.kycSubmittedAt)}
                        {u.riskCategory && ` · Risk: ${u.riskCategory}`}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                        STATUS_BADGE[u.status].className
                      )}
                    >
                      {STATUS_BADGE[u.status].label}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

AdminKycQueuePage.getLayout = withDashboardLayout("Review KYC");
