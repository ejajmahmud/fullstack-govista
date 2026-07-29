import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { ChevronRight, Plus, ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

type Item = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  logoKey: string | null;
  isActive: boolean;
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

export default function AdminBrokersPage() {
  const [items, setItems] = useState<Item[] | null>(null);

  useEffect(() => {
    fetch("/api/admin/brokers")
      .then((r) => r.json())
      .then((j) => setItems(j.ok ? j.data.items : []));
  }, []);

  return (
    <>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Pialang & IB Link</h2>
            <p className="mt-1 text-sm text-slate-500">
              Kelola broker partner. Setiap broker bisa punya multiple IB link (per paket atau umum).
            </p>
          </div>
          <Link href="/admin/brokers/new">
            <Button variant="clay">
              <Plus className="mr-1 h-4 w-4" /> Broker baru
            </Button>
          </Link>
        </div>

        <div className="clay-sm overflow-hidden">
          {items === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Belum ada broker. Klik <strong>Broker baru</strong> untuk mulai.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((b) => (
                <li key={b.id}>
                  <Link
                    href={`/admin/brokers/${b.id}`}
                    className="clay-press flex items-center gap-4 px-4 py-3 transition-colors hover:bg-slate-50"
                  >
                    <div className="flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                      {b.logoKey ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/api/files/${b.logoKey}`} alt={b.name} className="h-full w-full object-contain" />
                      ) : (
                        <ImageOff className="h-5 w-5 text-slate-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{b.name}</p>
                      <p className="font-mono text-xs text-slate-500">{b.code}</p>
                      {b.description && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{b.description}</p>
                      )}
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                        b.isActive
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                          : "bg-slate-50 text-slate-500 ring-slate-200"
                      )}
                    >
                      {b.isActive ? "Aktif" : "Nonaktif"}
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

AdminBrokersPage.getLayout = withDashboardLayout("Pialang");
