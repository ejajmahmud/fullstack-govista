import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/router";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Mail,
  MessageCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronUp,
  RotateCw,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/components/ui/confirm-dialog";
import toast from "react-hot-toast";

type Item = {
  id: string;
  channel: "email" | "whatsapp";
  topic: string;
  to: string;
  subject: string | null;
  status: "queued" | "sent" | "failed";
  providerRef: string | null;
  error: string | null;
  bodyPreview: string;
  hasBody: boolean;
  sentAt: string | null;
  createdAt: string;
  user: { id: string; fullName: string; email: string } | null;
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
  return {
    props: { email: session.user.email ?? "", name: session.user.name ?? "" },
  };
};

type StatusFilter = "failed" | "sent" | "queued" | "all";
type ChannelFilter = "all" | "email" | "whatsapp";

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

const STATUS_BADGE: Record<Item["status"], { variant: "success" | "warning" | "danger" | "neutral"; label: string }> = {
  sent: { variant: "success", label: "Terkirim" },
  queued: { variant: "warning", label: "Antri" },
  failed: { variant: "danger", label: "Gagal" },
};

const CHANNEL_LABEL: Record<Item["channel"], string> = {
  email: "Email",
  whatsapp: "WhatsApp",
};

export default function AdminNotificationsPage() {
  const router = useRouter();
  const confirm = useConfirm();
  const [items, setItems] = useState<Item[] | null>(null);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("failed");
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>("all");
  const [q, setQ] = useState("");

  // Sync from URL query string on first router-ready render
  useEffect(() => {
    if (!router.isReady) return;
    const s = router.query.status;
    if (typeof s === "string" && ["failed", "sent", "queued", "all"].includes(s)) {
      setStatusFilter(s as StatusFilter);
    }
    const c = router.query.channel;
    if (typeof c === "string" && ["all", "email", "whatsapp"].includes(c)) {
      setChannelFilter(c as ChannelFilter);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [bodyById, setBodyById] = useState<Record<string, string>>({});
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setItems(null);
    const params = new URLSearchParams();
    params.set("status", statusFilter);
    if (channelFilter !== "all") params.set("channel", channelFilter);
    if (q.trim()) params.set("q", q.trim());
    params.set("limit", "100");
    const r = await fetch(`/api/admin/notifications/log?${params.toString()}`);
    const j = await r.json();
    if (j.ok) {
      setItems(j.data.items);
      setTotal(j.data.total);
    } else {
      setItems([]);
      setTotal(0);
    }
  }, [statusFilter, channelFilter, q]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleExpand = async (item: Item) => {
    if (expanded === item.id) {
      setExpanded(null);
      return;
    }
    setExpanded(item.id);
    // Lazy-load full body on first expand
    if (!bodyById[item.id]) {
      const r = await fetch(`/api/admin/notifications/log/${item.id}`);
      const j = await r.json();
      if (j.ok) {
        setBodyById((s) => ({ ...s, [item.id]: j.data.body }));
      }
    }
  };

  const retry = async (item: Item) => {
    const ok = await confirm({
      title: `Kirim ulang notifikasi ini?`,
      description: `${CHANNEL_LABEL[item.channel]} → ${item.to}${item.subject ? ` · ${item.subject}` : ""}. Akan dibuat log baru saat retry.`,
      confirmLabel: "Kirim ulang",
    });
    if (!ok) return;
    setRetryingId(item.id);
    try {
      const r = await fetch(`/api/admin/notifications/log/${item.id}/retry`, {
        method: "POST",
      });
      const j = await r.json();
      if (!j.ok) {
        toast.error(j.error?.message ?? "Retry gagal");
        return;
      }
      if (j.data.ok) {
        toast.success("Notifikasi berhasil dikirim ulang");
      } else {
        toast.error(`Retry gagal: ${j.data.error ?? "unknown"}`);
      }
      await load();
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <>
      <div className="mx-auto max-w-6xl space-y-6">
        <header>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-400">
            Admin · Sistem
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-0.02em] text-navy-900">
            Log notifikasi
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Histori pengiriman email + WhatsApp. Bisa di-retry langsung untuk yang gagal.
          </p>
        </header>

        {/* Filters */}
        <Card variant="glass">
          <div className="flex flex-wrap items-center gap-3 p-4 sm:p-5">
            <div className="inline-flex rounded-md border border-zinc-200/70 bg-white/60 p-0.5 backdrop-blur">
              {(["failed", "sent", "queued", "all"] as StatusFilter[]).map((s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={cn(
                    "rounded px-3 py-1 text-xs font-medium transition-colors",
                    statusFilter === s
                      ? "bg-navy-900 text-white"
                      : "text-slate-600 hover:bg-zinc-100"
                  )}
                >
                  {s === "all" ? "Semua" : STATUS_BADGE[s as Item["status"]]?.label ?? s}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-md border border-zinc-200/70 bg-white/60 p-0.5 backdrop-blur">
              {(["all", "email", "whatsapp"] as ChannelFilter[]).map((c) => (
                <button
                  key={c}
                  onClick={() => setChannelFilter(c)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded px-3 py-1 text-xs font-medium transition-colors",
                    channelFilter === c
                      ? "bg-navy-900 text-white"
                      : "text-slate-600 hover:bg-zinc-100"
                  )}
                >
                  {c === "email" && <Mail className="h-3 w-3" />}
                  {c === "whatsapp" && <MessageCircle className="h-3 w-3" />}
                  {c === "all" ? "Semua channel" : CHANNEL_LABEL[c as Item["channel"]] ?? c}
                </button>
              ))}
            </div>

            <div className="relative ml-auto flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cari email / topic / error…"
                className="h-9 pl-8"
              />
            </div>
          </div>
        </Card>

        {/* Result count */}
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            {items === null
              ? "Memuat…"
              : `${items.length} dari ${total} entri`}
          </span>
        </div>

        {/* List */}
        <Card variant="glass" className="overflow-hidden">
          {items === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <Mail className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-3 text-sm text-slate-500">
                Tidak ada entri sesuai filter ini.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {items.map((it) => (
                <li key={it.id}>
                  <LogRow
                    item={it}
                    expanded={expanded === it.id}
                    body={bodyById[it.id] ?? null}
                    retrying={retryingId === it.id}
                    onToggle={() => toggleExpand(it)}
                    onRetry={() => retry(it)}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

AdminNotificationsPage.getLayout = withDashboardLayout("Log notifikasi");

function LogRow({
  item,
  expanded,
  body,
  retrying,
  onToggle,
  onRetry,
}: {
  item: Item;
  expanded: boolean;
  body: string | null;
  retrying: boolean;
  onToggle: () => void;
  onRetry: () => void;
}) {
  const cfg = STATUS_BADGE[item.status];
  const isEmail = item.channel === "email";
  const StatusIcon = item.status === "sent" ? CheckCircle2 : item.status === "failed" ? AlertTriangle : Clock;
  return (
    <div className={cn("transition-colors", expanded && "bg-white/60")}>
      <button
        onClick={onToggle}
        className="flex w-full items-start gap-3 px-5 py-3 text-left hover:bg-white/40 sm:px-6"
      >
        <span
          className={cn(
            "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-2xl",
            isEmail
              ? "clay-accent text-white"
              : "clay-navy text-white"
          )}
        >
          {isEmail ? <Mail className="h-3.5 w-3.5" /> : <MessageCircle className="h-3.5 w-3.5" />}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-slate-400">{item.topic}</span>
            <Badge variant={cfg.variant} size="sm" dot>
              {cfg.label}
            </Badge>
          </div>
          <p className="mt-0.5 truncate text-sm font-medium text-navy-900">
            {item.subject || (isEmail ? "(no subject)" : item.bodyPreview.slice(0, 80))}
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-500">
            → {item.to}
            {item.user && (
              <>
                {" · "}
                <span className="text-slate-600">{item.user.fullName}</span>
              </>
            )}
            {" · "}
            <span>{formatDate(item.createdAt)}</span>
          </p>
          {item.error && !expanded && (
            <p className="mt-1 truncate text-xs text-rose-700">
              <StatusIcon className="mr-1 inline h-3 w-3" />
              {item.error}
            </p>
          )}
        </div>

        <span className="shrink-0 self-center text-slate-400">
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {expanded && (
        <div className="space-y-4 border-t border-zinc-100 bg-white/50 px-5 py-4 sm:px-6">
          {item.error && (
            <div className="rounded-md border border-rose-200 bg-rose-50/80 px-3 py-2 text-sm">
              <p className="text-[11px] font-medium uppercase tracking-wide text-rose-600">
                Error
              </p>
              <p className="mt-0.5 font-mono text-xs text-rose-900">{item.error}</p>
            </div>
          )}
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Penerima
            </p>
            <p className="mt-0.5 text-sm font-medium text-navy-900">{item.to}</p>
            {item.user && (
              <p className="text-xs text-slate-500">
                {item.user.fullName} · {item.user.email}
              </p>
            )}
          </div>
          {item.providerRef && (
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                Provider reference
              </p>
              <p className="mt-0.5 font-mono text-xs text-slate-700">{item.providerRef}</p>
            </div>
          )}
          {item.sentAt && (
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                Dikirim pada
              </p>
              <p className="mt-0.5 font-mono text-xs text-slate-700">
                {formatDate(item.sentAt)}
              </p>
            </div>
          )}
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Body
            </p>
            <div className="mt-1 max-h-72 overflow-auto rounded-md border border-zinc-200 bg-zinc-50/60 p-3">
              {body === null ? (
                <p className="text-xs text-slate-400">Memuat…</p>
              ) : isEmail ? (
                <pre className="whitespace-pre-wrap break-words font-mono text-[11px] text-slate-700">
                  {body}
                </pre>
              ) : (
                <pre className="whitespace-pre-wrap break-words font-mono text-xs text-slate-700">
                  {body}
                </pre>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-zinc-100 pt-3">
            <Button
              size="sm"
              variant="outline"
              onClick={onRetry}
              disabled={retrying}
              className="rounded-xl"
            >
              <RotateCw className={cn("mr-1 h-3.5 w-3.5", retrying && "animate-spin")} />
              {retrying ? "Mengirim…" : "Kirim ulang"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
