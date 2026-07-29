import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/ui/Reveal";
import { ScrollText, ImageOff, ArrowRight, XCircle, IdCard, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PackageType, SubscriptionStatus, UserRole } from "@/lib/db/types";
import { useConfirm } from "@/components/ui/confirm-dialog";
import toast from "react-hot-toast";

type Item = {
  id: string;
  packageId: string;
  packageName: string;
  packageType: PackageType | null;
  imageKey: string | null;
  responsiblePerson: { name: string; licenseNumber: string } | null;
  status: SubscriptionStatus;
  startDate: string;
  endDate: string;
};

type Props = { email: string; name: string; role: UserRole };

const RENEW_WINDOW_DAYS = 7;
const DAY_MS = 86400_000;

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await requireLiveStatus(ctx, "dashboard.read");
  if ("redirect" in result) return result;
  if (result.user.role === "super_admin") {
    return { redirect: { destination: "/admin", permanent: false } };
  }
  return {
    props: { email: result.user.email, name: result.user.name, role: result.user.role },
  };
};

const BADGE: Record<"active" | "expired" | "cancelled", { label: string; cn: string }> = {
  active: { label: "Aktif", cn: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  expired: { label: "Berakhir", cn: "bg-slate-50 text-slate-500 ring-slate-200" },
  cancelled: { label: "Dibatalkan", cn: "bg-rose-50 text-rose-700 ring-rose-200" },
};

// Real-time effective state: an "active" row past its endDate is treated as
// expired immediately, without waiting for the server sweep.
function effectiveStatus(s: Item): "active" | "expired" | "cancelled" {
  if (s.status === "cancelled") return "cancelled";
  if (s.status === "expired" || new Date(s.endDate).getTime() < Date.now()) return "expired";
  return "active";
}

function daysRemaining(endIso: string): number {
  return Math.max(0, Math.ceil((new Date(endIso).getTime() - Date.now()) / DAY_MS));
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
}

export default function SubscriptionsPage() {
  const confirm = useConfirm();
  const [items, setItems] = useState<Item[] | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [renewingId, setRenewingId] = useState<string | null>(null);

  const load = async () => {
    setItems(null);
    const r = await fetch("/api/subscriptions");
    const j = await r.json();
    setItems(j.ok ? j.data.items : []);
  };

  useEffect(() => {
    void load();
  }, []);

  const cancel = async (s: Item) => {
    const ok = await confirm({
      title: `Berhenti berlangganan "${s.packageName}"?`,
      description:
        "Akses ke konten paket (signal, analisa, dll) akan langsung dihentikan. Tidak ada pengembalian dana untuk sisa masa langganan.",
      confirmLabel: "Berhenti berlangganan",
      danger: true,
    });
    if (!ok) return;
    setCancellingId(s.id);
    try {
      const r = await fetch(`/api/subscriptions/${s.id}/cancel`, { method: "POST" });
      const j = await r.json();
      if (!j.ok) {
        toast.error(j.error?.message ?? "Gagal membatalkan langganan");
        return;
      }
      toast.success("Langganan dibatalkan");
      await load();
    } finally {
      setCancellingId(null);
    }
  };

  const renew = async (s: Item) => {
    setRenewingId(s.id);
    try {
      const r = await fetch(`/api/subscriptions/${s.id}/renew`, { method: "POST" });
      const j = await r.json();
      if (!j.ok) {
        toast.error(j.error?.message ?? "Gagal memperpanjang");
        return;
      }
      window.location.href = j.data.nextUrl;
    } finally {
      setRenewingId(null);
    }
  };

  const active = (items ?? []).filter((s) => effectiveStatus(s) === "active");
  const history = (items ?? []).filter((s) => effectiveStatus(s) !== "active");

  const renderCard = (s: Item, idx: number) => {
    const eff = effectiveStatus(s);
    const cfg = BADGE[eff];
    const days = eff === "active" ? daysRemaining(s.endDate) : null;
    const isCancelling = cancellingId === s.id;
    const isRenewing = renewingId === s.id;
    // Renewable within 7 days of expiry, or once expired (not for cancelled).
    const canRenew = eff === "expired" || (eff === "active" && days !== null && days <= RENEW_WINDOW_DAYS);

    return (
      <Reveal key={s.id} index={idx} inView>
        <Card className="overflow-hidden rounded-2xl p-0">
          <div className="flex">
            <div className="relative aspect-video w-36 shrink-0 overflow-hidden bg-zinc-100 sm:w-44">
              {s.imageKey ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/files/${s.imageKey}`}
                  alt={s.packageName}
                  className={cn("absolute inset-0 h-full w-full object-cover", eff !== "active" && "opacity-60 grayscale")}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <ImageOff className="h-6 w-6 text-slate-300" />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1 p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="truncate text-sm font-medium text-navy-900">{s.packageName}</p>
                <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", cfg.cn)}>
                  {cfg.label}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {formatDate(s.startDate)} – {formatDate(s.endDate)}
              </p>
              {s.responsiblePerson && (
                <div className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-tight text-slate-500">
                  <IdCard className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                  <span className="min-w-0 truncate">
                    <span className="text-slate-700">{s.responsiblePerson.name}</span>
                    <span className="text-slate-400">
                      {" · "}
                      <span className="font-mono">{s.responsiblePerson.licenseNumber}</span>
                    </span>
                  </span>
                </div>
              )}
              {days !== null && (
                <p
                  className={cn(
                    "mt-2 font-mono text-sm font-semibold tabular-nums",
                    days <= RENEW_WINDOW_DAYS ? "text-amber-600" : "text-accent2-700"
                  )}
                >
                  {days > 0 ? `${days} hari tersisa` : "Berakhir hari ini"}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 bg-zinc-50/50 px-4 py-2">
            {eff === "active" ? (
              <Link
                href={`/dashboard/packages/${s.packageId}`}
                className="group inline-flex items-center gap-1 text-xs font-medium text-accent2-700 hover:underline"
              >
                Buka konten paket{" "}
                <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
              </Link>
            ) : s.status === "cancelled" ? (
              <Link href="/dashboard/products" className="text-xs font-medium text-accent2-700 hover:underline">
                Beli lagi via katalog
              </Link>
            ) : (
              <span className="text-xs text-slate-400">Masa langganan berakhir</span>
            )}

            <div className="flex items-center gap-1.5">
              {canRenew && (
                <Button
                  variant="clay"
                  size="sm"
                  onClick={() => renew(s)}
                  disabled={isRenewing}
                  className="h-7 rounded-xl px-2.5 text-xs"
                >
                  <RefreshCw className={cn("mr-1 h-3.5 w-3.5", isRenewing && "animate-spin")} />
                  {isRenewing ? "Memproses…" : "Perpanjang"}
                </Button>
              )}
              {eff === "active" && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => cancel(s)}
                  disabled={isCancelling}
                  className="h-7 rounded-xl px-2 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                >
                  <XCircle className="mr-1 h-3.5 w-3.5" />
                  {isCancelling ? "Memproses…" : "Berhenti"}
                </Button>
              )}
            </div>
          </div>
        </Card>
      </Reveal>
    );
  };

  return (
    <>
      <div className="mx-auto max-w-5xl space-y-6">
        <Reveal>
          <p className="eyebrow text-accent2-600">Langganan</p>
          <h2 className="mt-1 text-display-sm text-navy-900">Langganan saya</h2>
          <p className="mt-2 text-sm text-slate-500">Paket aktif dan riwayat langganan Anda.</p>
        </Reveal>

        {items === null ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className="h-32 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <Card variant="muted" className="p-12 text-center">
            <ScrollText className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm text-slate-500">Belum ada langganan.</p>
            <Link href="/dashboard/products" className="mt-2 inline-block text-sm font-medium text-accent2-600 hover:underline">
              Jelajahi katalog →
            </Link>
          </Card>
        ) : (
          <div className="space-y-8">
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-navy-900">Aktif</h3>
              {active.length === 0 ? (
                <Card variant="muted" className="p-6 text-center text-sm text-slate-500">
                  Tidak ada langganan aktif.{" "}
                  <Link href="/dashboard/products" className="font-medium text-accent2-600 hover:underline">
                    Jelajahi katalog →
                  </Link>
                </Card>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{active.map(renderCard)}</div>
              )}
            </section>

            {history.length > 0 && (
              <section className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-500">Riwayat</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{history.map(renderCard)}</div>
              </section>
            )}
          </div>
        )}
      </div>
    </>
  );
}

SubscriptionsPage.getLayout = withDashboardLayout("Langganan saya");
