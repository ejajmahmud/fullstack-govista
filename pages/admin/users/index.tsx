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
import { Reveal } from "@/components/ui/Reveal";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { UserStatus } from "@/lib/db/types";

type Item = {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  role: "user" | "admin";
  status: UserStatus;
  riskCategory: "conservative" | "moderate" | "aggressive" | null;
  kycSubmittedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
};

type Props = { email: string; name: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "users.read.all")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  return { props: { email: session.user.email ?? "", name: session.user.name ?? "" } };
};

const STATUS_BADGE: Record<UserStatus, { label: string; cn: string }> = {
  pending_questionnaire: { label: "Kuesioner", cn: "bg-slate-100 text-slate-700 ring-slate-200" },
  pending_activation: { label: "Aktivasi", cn: "bg-blue-50 text-blue-700 ring-blue-200" },
  pending_onboarding: { label: "Onboarding", cn: "bg-indigo-50 text-indigo-700 ring-indigo-200" },
  pending_kyc_review: { label: "Review KYC", cn: "bg-amber-50 text-amber-700 ring-amber-200" },
  active: { label: "Aktif", cn: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  kyc_rejected: { label: "KYC ditolak", cn: "bg-red-50 text-red-700 ring-red-200" },
  suspended: { label: "Ditangguhkan", cn: "bg-rose-50 text-rose-800 ring-rose-200" },
};

const STATUS_TABS: { key: string; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "active", label: "Aktif" },
  { key: "pending_kyc_review", label: "Review KYC" },
  { key: "kyc_rejected", label: "KYC ditolak" },
  { key: "suspended", label: "Ditangguhkan" },
  { key: "pending_activation", label: "Belum aktivasi" },
];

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

export default function AdminUsersPage() {
  const [filter, setFilter] = useState<string>("all");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Item[] | null>(null);

  useEffect(() => {
    setItems(null);
    const params = new URLSearchParams({ status: filter, role: "user" });
    if (q.trim()) params.set("q", q.trim());
    let aborted = false;
    fetch(`/api/admin/users?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => {
        if (aborted) return;
        setItems(j.ok ? j.data.items : []);
      });
    return () => {
      aborted = true;
    };
  }, [filter, q]);

  return (
    <>
      <div className="mx-auto max-w-6xl space-y-6">
        <Reveal>
          <p className="eyebrow">Admin · Akun</p>
          <h2 className="mt-2 text-display-sm text-navy-900">Pengguna</h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Kelola akun klien — suspend, reset password, kirim ulang aktivasi.
          </p>
        </Reveal>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {STATUS_TABS.map((t) => (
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
            placeholder="Cari email/nama/telepon…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="sm:max-w-xs"
          />
        </div>

        <Card variant="glass" className="overflow-hidden p-0">
          {items === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">Tidak ada user.</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((u) => (
                <li key={u.id}>
                  <Link
                    href={`/admin/users/${u.id}`}
                    className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {u.fullName}{" "}
                        <span className="font-normal text-slate-400">· {u.email}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Telp: {u.phone} · Login terakhir: {formatDate(u.lastLoginAt)}
                        {u.riskCategory && ` · ${u.riskCategory}`}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                        STATUS_BADGE[u.status].cn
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

AdminUsersPage.getLayout = withDashboardLayout("Pengguna");
