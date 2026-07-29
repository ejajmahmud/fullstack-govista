import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronRight, Plus, ImageOff } from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";
import { PACKAGE_TYPES, type PackageType } from "@/lib/db/types";

type Item = {
  id: string;
  name: string;
  type: PackageType;
  price: number;
  durationDays: number;
  isActive: boolean;
  imageKey: string | null;
  createdAt: string;
  subscriptions: {
    active: number;
    expiringSoon: number;
    expired: number;
    cancelled: number;
  };
};

type Props = { email: string; name: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "packages.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  return { props: { email: session.user.email ?? "", name: session.user.name ?? "" } };
};

const TYPE_LABEL: Record<PackageType, string> = {
  education: "Education",
  signal: "Signal",
  ea: "EA",
  combo: "Combo",
};

export default function AdminProductsPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [typeFilter, setTypeFilter] = useState<PackageType | "all">("all");
  const [q, setQ] = useState("");

  useEffect(() => {
    setItems(null);
    const params = new URLSearchParams({ status: statusFilter });
    if (typeFilter !== "all") params.set("type", typeFilter);
    if (q.trim()) params.set("q", q.trim());
    let aborted = false;
    fetch(`/api/admin/products?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => {
        if (aborted) return;
        setItems(j.ok ? j.data.items : []);
      });
    return () => {
      aborted = true;
    };
  }, [statusFilter, typeFilter, q]);

  return (
    <>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Paket layanan</h2>
            <p className="mt-1 text-sm text-slate-500">
              Kelola katalog produk yang dijual ke klien.
            </p>
          </div>
          <Link href="/admin/products/new">
            <Button variant="clay">
              <Plus className="mr-1 h-4 w-4" /> Paket baru
            </Button>
          </Link>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {(["all", "active", "inactive"] as const).map((k) => (
              <button
                key={k}
                onClick={() => setStatusFilter(k)}
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-sm transition-colors",
                  statusFilter === k
                    ? "border-ocean-600 bg-ocean-50 text-ocean-700"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                )}
              >
                {k === "all" ? "Semua" : k === "active" ? "Aktif" : "Nonaktif"}
              </button>
            ))}
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as PackageType | "all")}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm"
            >
              <option value="all">Semua tipe</option>
              {PACKAGE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </div>
          <Input
            placeholder="Cari nama paket…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="sm:max-w-xs"
          />
        </div>

        <div className="clay-sm overflow-hidden">
          {items === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Belum ada paket. Klik <strong>Paket baru</strong> untuk membuat.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/admin/products/${p.id}`}
                    className="clay-press flex items-center gap-4 px-4 py-3 transition-colors hover:bg-slate-50"
                  >
                    <div className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                      {p.imageKey ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/files/${p.imageKey}`}
                          alt={p.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <ImageOff className="h-5 w-5 text-slate-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{p.name}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {TYPE_LABEL[p.type]} · {p.durationDays} hari · {formatIDR(p.price)}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <SubStat
                          label="Aktif"
                          value={p.subscriptions.active}
                          tone="emerald"
                        />
                        <SubStat
                          label="≤5h berakhir"
                          value={p.subscriptions.expiringSoon}
                          tone="amber"
                          highlight={p.subscriptions.expiringSoon > 0}
                        />
                        <SubStat
                          label="Berakhir"
                          value={p.subscriptions.expired}
                          tone="slate"
                        />
                        {p.subscriptions.cancelled > 0 && (
                          <SubStat
                            label="Dibatalkan"
                            value={p.subscriptions.cancelled}
                            tone="rose"
                          />
                        )}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                        p.isActive
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                          : "bg-slate-50 text-slate-500 ring-slate-200"
                      )}
                    >
                      {p.isActive ? "Aktif" : "Nonaktif"}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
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

AdminProductsPage.getLayout = withDashboardLayout("Produk");

const SUB_STAT_TONE: Record<string, string> = {
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  slate: "bg-slate-50 text-slate-600 ring-slate-200",
  rose: "bg-rose-50 text-rose-700 ring-rose-200",
};

function SubStat({
  label,
  value,
  tone,
  highlight,
}: {
  label: string;
  value: number;
  tone: keyof typeof SUB_STAT_TONE | string;
  highlight?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ring-1 ring-inset",
        SUB_STAT_TONE[tone] ?? SUB_STAT_TONE.slate,
        highlight && "ring-2 font-semibold"
      )}
    >
      <span className="font-semibold tabular-nums">{value}</span>
      <span className="text-[10px] uppercase tracking-wide opacity-80">{label}</span>
    </span>
  );
}
