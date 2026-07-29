import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronRight, Plus, Ticket } from "lucide-react";
import { cn } from "@/lib/utils";

type Item = {
  id: string;
  code: string;
  discountPct: number;
  appliesToAllPackages: boolean;
  packageIds: string[];
  validFrom: string;
  validUntil: string;
  isActive: boolean;
  usageCount: number;
  state: "active" | "upcoming" | "expired" | "inactive";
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

const STATE_BADGE: Record<Item["state"], string> = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  upcoming: "bg-blue-50 text-blue-700 ring-blue-200",
  expired: "bg-slate-100 text-slate-500 ring-slate-200",
  inactive: "bg-rose-50 text-rose-700 ring-rose-200",
};
const STATE_LABEL: Record<Item["state"], string> = {
  active: "Aktif",
  upcoming: "Belum berlaku",
  expired: "Kedaluwarsa",
  inactive: "Nonaktif",
};

function formatDateID(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminVouchersPage() {
  const [items, setItems] = useState<Item[] | null>(null);

  useEffect(() => {
    fetch("/api/admin/vouchers")
      .then((r) => r.json())
      .then((j) => setItems(j.ok ? j.data.items : []));
  }, []);

  return (
    <>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Voucher</h2>
            <p className="mt-1 text-sm text-slate-500">
              Kode promo diskon. Akan tampil di laporan keuangan sebagai potongan revenue.
            </p>
          </div>
          <Link href="/admin/vouchers/new">
            <Button variant="clay">
              <Plus className="mr-1 h-4 w-4" /> Voucher baru
            </Button>
          </Link>
        </div>

        <div className="clay-sm overflow-hidden bg-white">
          {items === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Belum ada voucher. Klik <strong>Voucher baru</strong> untuk membuat.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((v) => (
                <li key={v.id}>
                  <Link
                    href={`/admin/vouchers/${v.id}`}
                    className="clay-press flex items-center gap-4 px-4 py-3 transition-colors hover:bg-slate-50"
                  >
                    <div className="clay-navy flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white">
                      <Ticket className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-mono text-sm font-semibold text-slate-900">{v.code}</p>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                            STATE_BADGE[v.state]
                          )}
                        >
                          {STATE_LABEL[v.state]}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Diskon <strong className="text-slate-700">{v.discountPct}%</strong> ·{" "}
                        {v.appliesToAllPackages ? "Semua paket" : `${v.packageIds.length} paket`}
                        {" · "}
                        {formatDateID(v.validFrom)} → {formatDateID(v.validUntil)}
                        {v.usageCount > 0 ? ` · ${v.usageCount}x dipakai` : ""}
                      </p>
                    </div>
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

AdminVouchersPage.getLayout = withDashboardLayout("Voucher");
