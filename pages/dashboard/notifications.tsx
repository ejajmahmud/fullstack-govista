import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/router";
import type { GetServerSideProps } from "next";
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/ui/Reveal";
import { MarketLine } from "@/components/brand/MarketLine";
import { Bell, Check, CheckCheck, AlertTriangle, Info, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/lib/db/types";
import type { NotifTone } from "@/lib/db/models";

type Item = {
  id: string;
  type: string;
  tone: NotifTone;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

type Props = { email: string; name: string; role: UserRole };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await requireLiveStatus(ctx, "dashboard.read");
  if ("redirect" in result) return result;
  if (result.user.role === "super_admin") return { redirect: { destination: "/admin", permanent: false } };
  return {
    props: { email: result.user.email, name: result.user.name, role: result.user.role },
  };
};

const TONE_BAR: Record<NotifTone, string> = {
  info: "bg-blue-400",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  error: "bg-red-500",
};

export default function NotificationsPage() {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [items, setItems] = useState<Item[] | null>(null);
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    setItems(null);
    const params = new URLSearchParams({ filter, limit: "100" });
    const r = await fetch(`/api/notifications?${params.toString()}`);
    const j = await r.json();
    setItems(j.ok ? j.data.items : []);
  }, [filter]);

  const refreshCount = useCallback(async () => {
    const r = await fetch("/api/notifications/unread-count");
    const j = await r.json();
    if (j.ok) setUnread(j.data.count);
  }, []);

  useEffect(() => {
    void load();
    void refreshCount();
  }, [load, refreshCount]);

  const handleClick = async (n: Item) => {
    if (!n.readAt) {
      await fetch(`/api/notifications/${n.id}/read`, { method: "PATCH" });
      setUnread((c) => Math.max(0, c - 1));
    }
    if (n.link) {
      void router.push(n.link);
    } else {
      // Just mark as read in-place
      setItems((s) => s?.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)) ?? s);
    }
  };

  const markAllRead = async () => {
    await fetch("/api/notifications/read-all", { method: "POST" });
    setItems((s) => s?.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })) ?? s);
    setUnread(0);
    if (filter === "unread") await load();
  };

  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6">
        <Reveal>
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Notifikasi</p>
              <h2 className="mt-1 text-display-sm text-navy-900">Notifikasi</h2>
              <p className="mt-2 text-sm text-slate-500">
                {unread > 0 ? `${unread} notifikasi belum dibaca` : "Semua notifikasi sudah dibaca"}
              </p>
            </div>
            {unread > 0 && (
              <Button variant="outline" onClick={markAllRead} className="rounded-xl">
                <CheckCheck className="mr-1 h-4 w-4" /> Tandai semua dibaca
              </Button>
            )}
          </div>
        </Reveal>

        <div className="flex gap-2">
          {(["all", "unread"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={cn(
                "rounded-xl border px-3 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent2-400",
                filter === k
                  ? "border-accent2-600 bg-accent2-50 text-accent2-700"
                  : "border-zinc-200 bg-white text-slate-600 hover:bg-zinc-50"
              )}
            >
              {k === "all" ? "Semua" : `Belum dibaca${unread > 0 ? ` (${unread})` : ""}`}
            </button>
          ))}
        </div>

        {items === null ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <Reveal index={1}>
            <div className="clay-sm relative overflow-hidden rounded-2xl border border-dashed border-zinc-200 bg-white p-12 text-center">
              <MarketLine
                aria-hidden
                variant="light"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full opacity-50"
              />
              <div className="relative">
                <Bell className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-3 text-sm text-slate-500">
                  {filter === "unread" ? "Tidak ada notifikasi belum dibaca." : "Belum ada notifikasi."}
                </p>
              </div>
            </div>
          </Reveal>
        ) : (
          <div className="space-y-2">
            {items.map((n, i) => (
              <Reveal key={n.id} index={i} inView>
                <button
                  type="button"
                  onClick={() => handleClick(n)}
                  className={cn(
                    "clay-sm clay-press group flex w-full gap-3 rounded-2xl border bg-white p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent2-400",
                    !n.readAt ? "border-accent2-200 ring-1 ring-accent2-100" : "border-zinc-200"
                  )}
                >
                  <span className={cn("w-1 shrink-0 self-stretch rounded-full", TONE_BAR[n.tone])} />
                  <ToneIcon tone={n.tone} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={cn(
                          "text-sm",
                          n.readAt ? "text-slate-700" : "font-semibold text-navy-900"
                        )}
                      >
                        {n.title}
                      </p>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-slate-400">
                        {new Date(n.createdAt).toLocaleString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{n.body}</p>
                    {n.link && (
                      <p className="mt-1 text-xs text-accent2-600 group-hover:underline">
                        Buka → {n.link}
                      </p>
                    )}
                  </div>
                  {!n.readAt && (
                    <span className="shrink-0 rounded-full bg-accent2-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                      baru
                    </span>
                  )}
                </button>
              </Reveal>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

NotificationsPage.getLayout = withDashboardLayout("Notifikasi");

function ToneIcon({ tone }: { tone: NotifTone }) {
  const map: Record<NotifTone, { icon: React.ReactNode; cn: string }> = {
    info: { icon: <Info className="h-5 w-5" />, cn: "text-blue-600 bg-blue-50" },
    success: { icon: <Check className="h-5 w-5" />, cn: "text-emerald-600 bg-emerald-50" },
    warning: { icon: <AlertTriangle className="h-5 w-5" />, cn: "text-amber-600 bg-amber-50" },
    error: { icon: <AlertCircle className="h-5 w-5" />, cn: "text-red-600 bg-red-50" },
  };
  const cfg = map[tone];
  return (
    <span className={cn("clay-sm flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl", cfg.cn)}>
      {cfg.icon}
    </span>
  );
}
