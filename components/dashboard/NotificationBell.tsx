import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { Bell, Check, CheckCheck, X, AlertTriangle, Info, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { NotifTone } from "@/lib/db/models";

type NotifItem = {
  id: string;
  type: string;
  tone: NotifTone;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

const POLL_INTERVAL_MS = 60_000; // poll every 60s when tab focused

export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotifItem[] | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchUnreadCount = useCallback(async () => {
    try {
      const r = await fetch("/api/notifications/unread-count");
      const j = await r.json();
      if (j.ok) setUnreadCount(j.data.count);
    } catch {
      /* swallow — best-effort */
    }
  }, []);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/notifications?limit=10");
      const j = await r.json();
      if (j.ok) setItems(j.data.items);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial + polling
  useEffect(() => {
    void fetchUnreadCount();
    pollTimer.current = setInterval(() => {
      if (document.visibilityState === "visible") void fetchUnreadCount();
    }, POLL_INTERVAL_MS);
    return () => {
      if (pollTimer.current) clearInterval(pollTimer.current);
    };
  }, [fetchUnreadCount]);

  // Refetch when route changes (so notifications stay accurate)
  useEffect(() => {
    const handler = () => void fetchUnreadCount();
    router.events.on("routeChangeComplete", handler);
    return () => router.events.off("routeChangeComplete", handler);
  }, [router.events, fetchUnreadCount]);

  const toggle = async () => {
    if (!open) {
      await fetchItems();
    }
    setOpen((v) => !v);
  };

  const handleClick = async (n: NotifItem) => {
    if (!n.readAt) {
      await fetch(`/api/notifications/${n.id}/read`, { method: "PATCH" });
      // Optimistic local update
      setItems((s) => s?.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)) ?? s);
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    if (n.link) {
      setOpen(false);
      void router.push(n.link);
    }
  };

  const markAllRead = async () => {
    await fetch("/api/notifications/read-all", { method: "POST" });
    setItems((s) => s?.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })) ?? s);
    setUnreadCount(0);
  };

  const markRead = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await fetch(`/api/notifications/${id}/read`, { method: "PATCH" });
    setItems((s) => s?.map((x) => (x.id === id ? { ...x, readAt: new Date().toISOString() } : x)) ?? s);
    setUnreadCount((c) => Math.max(0, c - 1));
  };

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Notifications"
        className="relative"
        onClick={toggle}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} aria-hidden />
          <div
            role="menu"
            className="absolute right-0 z-40 mt-2 w-[360px] origin-top-right overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Notifikasi</h3>
                {unreadCount > 0 && <p className="text-xs text-slate-500">{unreadCount} belum dibaca</p>}
              </div>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <button
                    onClick={markAllRead}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-ocean-600 hover:bg-ocean-50"
                  >
                    <CheckCheck className="h-3 w-3" /> Tandai semua
                  </button>
                )}
                <button
                  onClick={() => setOpen(false)}
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-50"
                  aria-label="Tutup"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="max-h-[28rem] overflow-y-auto">
              {loading ? (
                <div className="space-y-2 p-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="h-16 animate-pulse rounded-md bg-slate-100" />
                  ))}
                </div>
              ) : !items || items.length === 0 ? (
                <div className="flex flex-col items-center px-4 py-12 text-center">
                  <Bell className="h-8 w-8 text-slate-300" />
                  <p className="mt-2 text-sm text-slate-500">Belum ada notifikasi.</p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {items.map((n) => (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => handleClick(n)}
                        className={cn(
                          "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50",
                          !n.readAt && "bg-ocean-50/40"
                        )}
                      >
                        <ToneIcon tone={n.tone} />
                        <div className="min-w-0 flex-1">
                          <p
                            className={cn(
                              "text-sm",
                              n.readAt ? "text-slate-700" : "font-semibold text-slate-900"
                            )}
                          >
                            {n.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{n.body}</p>
                          <p className="mt-1 text-[11px] text-slate-400">{relativeTime(n.createdAt)}</p>
                        </div>
                        {!n.readAt && (
                          <button
                            type="button"
                            onClick={(e) => markRead(n.id, e)}
                            className="rounded-full p-1 text-slate-400 hover:bg-slate-200"
                            aria-label="Tandai dibaca"
                          >
                            <Check className="h-3 w-3" />
                          </button>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border-t border-slate-100 px-4 py-2 text-center">
              <Link
                href="/dashboard/notifications"
                onClick={() => setOpen(false)}
                className="text-xs font-medium text-ocean-600 hover:underline"
              >
                Lihat semua →
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ToneIcon({ tone }: { tone: NotifTone }) {
  const map: Record<NotifTone, { icon: React.ReactNode; cn: string }> = {
    info: { icon: <Info className="h-4 w-4" />, cn: "text-blue-500 bg-blue-50" },
    success: { icon: <Check className="h-4 w-4" />, cn: "text-emerald-600 bg-emerald-50" },
    warning: { icon: <AlertTriangle className="h-4 w-4" />, cn: "text-amber-600 bg-amber-50" },
    error: { icon: <AlertCircle className="h-4 w-4" />, cn: "text-red-600 bg-red-50" },
  };
  const cfg = map[tone];
  return (
    <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full", cfg.cn)}>
      {cfg.icon}
    </span>
  );
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return "baru saja";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} menit lalu`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} jam lalu`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day} hari lalu`;
  return new Date(iso).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "2-digit" });
}
