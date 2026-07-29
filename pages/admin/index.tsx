import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { Db } from "@/lib/db/client";
import { User, NotificationLog, Purchase } from "@/lib/db/models";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  ShieldAlert,
  Users,
  UserCheck,
  Mail,
  AlertTriangle,
  Receipt,
  ChevronRight,
} from "lucide-react";
import Link from "next/link";
import { formatIDR, cn } from "@/lib/utils";
import { Reveal } from "@/components/ui/Reveal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { MarketLine } from "@/components/brand/MarketLine";

type PendingPayment = {
  id: string;
  purchaseNo: string;
  packageName: string;
  amount: number;
  proofUploadedAt: string | null;
  user: { fullName: string; email: string } | null;
};

type Props = {
  email: string;
  name: string;
  kpis: {
    pendingKyc: number;
    awaitingPayment: number;
    activeUsers: number;
    rejectedUsers: number;
    totalUsers: number;
    failedNotifs: number;
  };
  pendingPayments: PendingPayment[];
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "system.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }

  await Db.connect();

  const [pendingKyc, activeUsers, rejectedUsers, totalUsers, failedNotifs, awaitingPayment, pendingPaymentDocs] =
    await Promise.all([
      User.countDocuments({ role: "user", status: "pending_kyc_review" }),
      User.countDocuments({ role: "user", status: "active" }),
      User.countDocuments({ role: "user", status: "kyc_rejected" }),
      User.countDocuments({ role: "user" }),
      NotificationLog.countDocuments({ status: "failed" }),
      Purchase.countDocuments({ status: "awaiting_review" }),
      Purchase.find({ status: "awaiting_review" })
        .sort({ "manualTransfer.proofUploadedAt": -1, createdAt: -1 })
        .limit(8)
        .lean(),
    ]);

  const userIds = Array.from(new Set(pendingPaymentDocs.map((p) => String(p.userId))));
  const users = await User.find({ _id: { $in: userIds } })
    .select("fullName email")
    .lean();
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  const pendingPayments: PendingPayment[] = pendingPaymentDocs.map((p) => {
    const u = userMap.get(String(p.userId));
    return {
      id: String(p._id),
      purchaseNo: p.purchaseNo,
      packageName: p.packageSnapshot.name,
      amount: p.amount,
      proofUploadedAt: p.manualTransfer?.proofUploadedAt
        ? p.manualTransfer.proofUploadedAt.toISOString()
        : null,
      user: u ? { fullName: u.fullName, email: u.email } : null,
    };
  });

  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
      kpis: {
        pendingKyc,
        awaitingPayment,
        activeUsers,
        rejectedUsers,
        totalUsers,
        failedNotifs,
      },
      pendingPayments,
    },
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

export default function AdminOverviewPage(props: Props) {
  const k = props.kpis;
  return (
    <>
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Heading */}
        <Reveal className="relative overflow-hidden">
          <p className="eyebrow">Admin · Ringkasan</p>
          <h2 className="mt-2 text-display-sm text-navy-900">
            Selamat datang kembali.
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Status operasional govista hari ini. Tindakan yang perlu perhatian Anda muncul di bagian bawah.
          </p>
          <MarketLine
            variant="navy"
            className="pointer-events-none absolute -right-6 -top-2 hidden h-16 w-56 opacity-60 sm:block"
          />
        </Reveal>

        {/* KPI grid */}
        <section>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-3">
            <KpiTile
              label="Konfirmasi pembayaran"
              value={k.awaitingPayment}
              icon={<Receipt className="h-4 w-4" />}
              tone={k.awaitingPayment > 0 ? "highlight" : "default"}
              href="/admin/purchases"
            />
            <KpiTile
              label="Antrian KYC"
              value={k.pendingKyc}
              icon={<ShieldAlert className="h-4 w-4" />}
              tone={k.pendingKyc > 0 ? "highlight" : "default"}
              href="/admin/kyc"
            />
            <KpiTile
              label="Notif gagal"
              value={k.failedNotifs}
              icon={<Mail className="h-4 w-4" />}
              hint="Email/WA"
              tone={k.failedNotifs > 0 ? "highlight" : "default"}
              href="/admin/notifications?status=failed"
            />
            <KpiTile label="User aktif" value={k.activeUsers} icon={<UserCheck className="h-4 w-4" />} href="/admin/users" />
            <KpiTile label="KYC ditolak" value={k.rejectedUsers} icon={<AlertTriangle className="h-4 w-4" />} />
            <KpiTile label="Total user" value={k.totalUsers} icon={<Users className="h-4 w-4" />} hint="Semua role" />
          </div>
        </section>

        {/* Action queues */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Payment confirmation panel — span 2 cols */}
          <Reveal inView index={0} className="lg:col-span-2">
          <Card variant="glass">
            <div className="flex items-end justify-between gap-3 border-b border-zinc-100 px-5 py-4 sm:px-6">
              <div>
                <p className="eyebrow">Tindakan</p>
                <h3 className="mt-1 text-lg font-semibold tracking-[-0.01em] text-navy-900">
                  Konfirmasi pembayaran
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Transfer manual yang menunggu verifikasi admin.
                </p>
              </div>
              {k.awaitingPayment > 0 && (
                <Link
                  href="/admin/purchases"
                  className="shrink-0 text-xs font-medium text-accent2-700 hover:underline"
                >
                  Lihat semua →
                </Link>
              )}
            </div>

            {props.pendingPayments.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Receipt className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-3 text-sm text-slate-500">
                  Tidak ada pembayaran menunggu verifikasi.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {props.pendingPayments.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/admin/purchases/${p.id}`}
                      className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-zinc-50 sm:px-6"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-medium text-navy-900">
                            {p.packageName}
                          </p>
                          <span className="font-mono text-[11px] text-slate-400">
                            {p.purchaseNo}
                          </span>
                        </div>
                        {p.user && (
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {p.user.fullName} · {p.user.email}
                          </p>
                        )}
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          Bukti diupload {formatDate(p.proofUploadedAt)}
                        </p>
                      </div>
                      <p className="shrink-0 font-mono text-sm font-semibold tabular-nums text-navy-900">
                        {formatIDR(p.amount)}
                      </p>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          </Reveal>

          {/* Quick actions panel */}
          <Reveal inView index={1}>
          <Card variant="glass">
            <div className="px-5 py-4 sm:px-6">
              <p className="eyebrow">Aksi cepat</p>
              <h3 className="mt-1 text-lg font-semibold tracking-[-0.01em] text-navy-900">
                Operasional harian
              </h3>
            </div>
            <div className="space-y-2 px-5 pb-5 sm:px-6 sm:pb-6">
              <ActionItem
                href="/admin/purchases"
                icon={<Receipt className="h-4 w-4" />}
                label="Review pembayaran"
                count={k.awaitingPayment}
              />
              <ActionItem
                href="/admin/kyc"
                icon={<ShieldAlert className="h-4 w-4" />}
                label="Review KYC"
                count={k.pendingKyc}
              />
              <ActionItem
                href="/admin/users"
                icon={<Users className="h-4 w-4" />}
                label="Kelola pengguna"
              />
              <Button
                asChild
                size="sm"
                variant="outline"
                className="mt-2 w-full justify-center rounded-xl"
              >
                <Link href="/admin/reports/financial">
                  Lihat laporan keuangan →
                </Link>
              </Button>
            </div>
          </Card>
          </Reveal>
        </section>

        {/* Secondary stats grid */}
        <section>
          <p className="eyebrow mb-3">Detail user</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <DetailTile
              label="User aktif"
              value={k.activeUsers}
              hint={`Dari total ${k.totalUsers} terdaftar`}
              icon={<UserCheck className="h-5 w-5 text-emerald-600" />}
            />
            <DetailTile
              label="KYC ditolak"
              value={k.rejectedUsers}
              hint="Menunggu re-upload dokumen"
              icon={<AlertTriangle className="h-5 w-5 text-rose-500" />}
            />
            <DetailTile
              label="Notifikasi gagal"
              value={k.failedNotifs}
              hint="Email atau WA tidak terkirim"
              icon={<Mail className="h-5 w-5 text-slate-400" />}
            />
          </div>
        </section>
      </div>
    </>
  );
}

AdminOverviewPage.getLayout = withDashboardLayout("Overview");

function KpiTile({
  label,
  value,
  hint,
  icon,
  tone = "default",
  href,
}: {
  label: string;
  value: number;
  hint?: string;
  icon?: React.ReactNode;
  tone?: "default" | "highlight";
  href?: string;
}) {
  const highlight = tone === "highlight";
  const content = (
    <div className={cn("clay h-full p-4", href && "clay-press")}>
      <div className="flex items-center justify-between">
        <span
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-xl",
            highlight ? "clay-accent" : "bg-navy-50 text-navy-600 shadow-glass-sm"
          )}
        >
          {icon}
        </span>
        {highlight && value > 0 && (
          <span className="rounded-full bg-amber-100/80 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
            Perlu tindakan
          </span>
        )}
      </div>
      <AnimatedNumber
        value={value}
        className="mt-3 block font-mono text-[28px] font-bold leading-none tabular-nums tracking-tight text-navy-900"
      />
      <p className="mt-1.5 truncate text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">
        {label}
      </p>
      {hint && <p className="mt-0.5 truncate text-[11px] text-slate-400">{hint}</p>}
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full">
      {content}
    </Link>
  ) : (
    content
  );
}

function ActionItem({
  href,
  icon,
  label,
  count,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  count?: number;
}) {
  return (
    <Link
      href={href}
      className="clay-sm clay-press flex items-center gap-3 bg-white/60 px-3 py-2"
    >
      <span className="clay-navy flex h-7 w-7 items-center justify-center rounded-2xl text-white">
        {icon}
      </span>
      <span className="flex-1 text-sm font-medium text-navy-900">{label}</span>
      {count !== undefined && count > 0 && (
        <span className="font-mono text-xs font-semibold tabular-nums text-amber-700">
          {count}
        </span>
      )}
      <ChevronRight className="h-4 w-4 text-slate-300" />
    </Link>
  );
}

function DetailTile({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: number;
  hint: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="clay-sm bg-white/70 p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        {icon}
      </div>
      <AnimatedNumber
        value={value}
        className="mt-2 block font-mono text-2xl font-semibold tabular-nums text-navy-900"
      />
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </div>
  );
}
