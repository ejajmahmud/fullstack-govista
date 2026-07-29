import { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { Db } from "@/lib/db/client";
import { ServicePackage, Subscription, User } from "@/lib/db/models";
import type { PackageType, SubscriptionStatus } from "@/lib/db/types";
import { ProductService, type PackageSubscriptionStats } from "@/lib/services/ProductService";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { ProductForm, type ProductFormValue } from "@/components/admin/ProductForm";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Archive, FileText, Users, AlertTriangle, Clock, CheckCircle2, XCircle } from "lucide-react";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils";

type RecentSub = {
  id: string;
  userName: string;
  userEmail: string;
  userId: string;
  status: SubscriptionStatus;
  startDate: string;
  endDate: string;
  daysToEnd: number | null;
};

type Props = {
  email: string;
  name: string;
  product: ProductFormValue;
  justSaved: boolean;
  stats: PackageSubscriptionStats;
  expiringSoonDays: number;
  recentSubs: RecentSub[];
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "packages.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  const id = ctx.params?.id;
  if (typeof id !== "string") return { notFound: true };

  await Db.connect();
  const p = await ServicePackage.findById(id).lean();
  if (!p) return { notFound: true };

  const [statsMap, recentSubDocs] = await Promise.all([
    ProductService.getSubscriptionStats([p._id]),
    Subscription.find({ packageId: p._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
  ]);
  const stats = statsMap.get(String(p._id)) ?? {
    active: 0,
    expiringSoon: 0,
    expired: 0,
    cancelled: 0,
  };

  const userIds = Array.from(new Set(recentSubDocs.map((s) => String(s.userId))));
  const users = await User.find({ _id: { $in: userIds } })
    .select("fullName email")
    .lean();
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  const now = Date.now();
  const recentSubs: RecentSub[] = recentSubDocs.map((s) => {
    const u = userMap.get(String(s.userId));
    const daysToEnd =
      s.status === "active"
        ? Math.max(0, Math.ceil((s.endDate.getTime() - now) / 86400_000))
        : null;
    return {
      id: String(s._id),
      userName: u?.fullName ?? "(user dihapus)",
      userEmail: u?.email ?? "—",
      userId: String(s.userId),
      status: s.status,
      startDate: s.startDate.toISOString(),
      endDate: s.endDate.toISOString(),
      daysToEnd,
    };
  });

  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
      product: {
        id: String(p._id),
        name: p.name,
        type: p.type as PackageType,
        description: p.description,
        price: p.price,
        durationDays: p.durationDays,
        performanceFeePct: p.performanceFeePct ?? "",
        headCoordinatorCommissionPct: p.headCoordinatorCommissionPct ?? "",
        developerCommissionPct: p.developerCommissionPct ?? "",
        features: p.features ?? [],
        isActive: p.isActive,
        imageKey: p.imageKey ?? null,
        responsiblePersonId: p.responsiblePersonId ? String(p.responsiblePersonId) : "",
        nomenclature: p.nomenclature ?? "000",
      },
      justSaved: typeof ctx.query.saved === "string",
      stats,
      expiringSoonDays: ProductService.expiringSoonDays,
      recentSubs,
    },
  };
};

export default function EditProductPage(props: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const [archiving, setArchiving] = useState(false);

  const onArchive = async () => {
    const ok = await confirm({
      title: `Nonaktifkan paket "${props.product.name}"?`,
      description: "Paket tidak akan tampil di katalog user. Bisa diaktifkan kembali kapan saja.",
      confirmLabel: "Nonaktifkan",
      danger: true,
    });
    if (!ok) return;
    setArchiving(true);
    try {
      const res = await fetch(`/api/admin/products/${props.product.id}`, { method: "DELETE" });
      const json = await res.json();
      if (json.ok) {
        router.replace("/admin/products");
      }
    } finally {
      setArchiving(false);
    }
  };

  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href="/admin/products"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke daftar
        </Link>

        <div className="flex items-end justify-between gap-3">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">{props.product.name}</h2>
          <div className="flex gap-2">
            <Link href={`/admin/products/${props.product.id}/content`}>
              <Button variant="outline" size="sm">
                <FileText className="mr-1 h-4 w-4" /> Konten paket
              </Button>
            </Link>
            {props.product.isActive && (
              <Button variant="outline" size="sm" onClick={onArchive} disabled={archiving}>
                <Archive className="mr-1 h-4 w-4" /> {archiving ? "Memproses…" : "Arsipkan"}
              </Button>
            )}
          </div>
        </div>

        {props.justSaved && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            Perubahan tersimpan.
          </div>
        )}

        <SubscriptionStatsCard
          stats={props.stats}
          expiringSoonDays={props.expiringSoonDays}
          recentSubs={props.recentSubs}
        />

        <ProductForm initial={props.product} />
      </div>
    </>
  );
}

EditProductPage.getLayout = withDashboardLayout("Detail Produk");

function SubscriptionStatsCard({
  stats,
  expiringSoonDays,
  recentSubs,
}: {
  stats: PackageSubscriptionStats;
  expiringSoonDays: number;
  recentSubs: RecentSub[];
}) {
  return (
    <section className="clay-sm overflow-hidden">
      <div className="border-b border-slate-100 px-5 py-4">
        <h3 className="text-base font-semibold text-slate-900">Langganan paket ini</h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Snapshot subscriber per status. &ldquo;Sedikit lagi berakhir&rdquo; = sisa ≤{" "}
          {expiringSoonDays} hari.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 px-5 py-4 sm:grid-cols-4">
        <StatBlock
          label="Aktif"
          value={stats.active}
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone="emerald"
        />
        <StatBlock
          label={`≤${expiringSoonDays} hari berakhir`}
          value={stats.expiringSoon}
          icon={<AlertTriangle className="h-4 w-4" />}
          tone="amber"
          highlight={stats.expiringSoon > 0}
        />
        <StatBlock
          label="Sudah berakhir"
          value={stats.expired}
          icon={<Clock className="h-4 w-4" />}
          tone="slate"
        />
        <StatBlock
          label="Dibatalkan"
          value={stats.cancelled}
          icon={<XCircle className="h-4 w-4" />}
          tone="rose"
        />
      </div>
      {recentSubs.length > 0 && (
        <>
          <div className="border-t border-slate-100 px-5 py-2 text-xs font-medium uppercase tracking-wide text-slate-500">
            10 langganan terbaru
          </div>
          <ul className="divide-y divide-slate-100">
            {recentSubs.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/admin/users/${s.userId}`}
                  className="clay-press flex items-center gap-3 px-5 py-2.5 hover:bg-slate-50"
                >
                  <Users className="h-4 w-4 shrink-0 text-slate-400" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {s.userName}
                    </p>
                    <p className="truncate text-xs text-slate-500">{s.userEmail}</p>
                  </div>
                  <SubStatusBadge status={s.status} daysToEnd={s.daysToEnd} expiringSoonDays={expiringSoonDays} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {recentSubs.length === 0 && (
        <p className="px-5 py-6 text-center text-xs text-slate-500">
          Belum ada user yang berlangganan paket ini.
        </p>
      )}
    </section>
  );
}

const STAT_TONE: Record<string, { bg: string; fg: string; ring: string }> = {
  emerald: { bg: "bg-emerald-50", fg: "text-emerald-700", ring: "ring-emerald-200" },
  amber: { bg: "bg-amber-50", fg: "text-amber-700", ring: "ring-amber-200" },
  slate: { bg: "bg-slate-50", fg: "text-slate-600", ring: "ring-slate-200" },
  rose: { bg: "bg-rose-50", fg: "text-rose-700", ring: "ring-rose-200" },
};

function StatBlock({
  label,
  value,
  icon,
  tone,
  highlight,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  tone: keyof typeof STAT_TONE;
  highlight?: boolean;
}) {
  const t = STAT_TONE[tone];
  return (
    <div
      className={cn(
        "rounded-2xl p-3 ring-1 ring-inset",
        t.bg,
        t.ring,
        highlight && "ring-2"
      )}
    >
      <div className={cn("flex items-center gap-1.5 text-xs font-medium", t.fg)}>
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{value}</p>
    </div>
  );
}

function SubStatusBadge({
  status,
  daysToEnd,
  expiringSoonDays,
}: {
  status: SubscriptionStatus;
  daysToEnd: number | null;
  expiringSoonDays: number;
}) {
  if (status === "active") {
    const isSoon = daysToEnd !== null && daysToEnd <= expiringSoonDays;
    return (
      <span
        className={cn(
          "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset tabular-nums",
          isSoon
            ? "bg-amber-50 text-amber-700 ring-amber-200"
            : "bg-emerald-50 text-emerald-700 ring-emerald-200"
        )}
      >
        {daysToEnd === 0 ? "Berakhir hari ini" : `${daysToEnd} hari lagi`}
      </span>
    );
  }
  if (status === "expired") {
    return (
      <span className="shrink-0 rounded-full bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
        Berakhir
      </span>
    );
  }
  return (
    <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
      Dibatalkan
    </span>
  );
}
