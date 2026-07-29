import { useCallback, useEffect, useRef, useState } from "react";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import { AuthGuards } from "@/lib/auth/guards";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Bot, Headset, Send, Star, Paperclip, X } from "lucide-react";

const ATTACH_ALLOWED = ["image/png", "image/jpeg", "application/pdf"];
import { cn } from "@/lib/utils";
import type { SupportTicketStatus, SupportMessageSenderRole } from "@/lib/db/types";
import toast from "react-hot-toast";

type Attachment = { fileKey: string; mime: string; name: string; size: number };
type Message = {
  id: string;
  senderRole: SupportMessageSenderRole;
  senderId: string | null;
  body: string;
  attachments: Attachment[];
  pending: boolean;
  createdAt: string;
};
type Ticket = {
  id: string;
  ticketNo: string;
  subject: string;
  category: string;
  status: SupportTicketStatus;
  priority: string;
  botEnded: boolean;
  csat: { rating: number; comment: string | null } | null;
  createdAt: string;
  lastMessageAt: string;
};

type Props = { email: string; name: string; id: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await AuthGuards.getSession(ctx.req, ctx.res);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (session.user.role !== "user") {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  const id = String(ctx.params?.id ?? "");
  return { props: { email: session.user.email ?? "", name: session.user.name ?? "", id } };
};

const STATUS_BADGE: Record<SupportTicketStatus, { label: string; variant: BadgeProps["variant"] }> = {
  bot: { label: "Asisten", variant: "info" },
  open: { label: "Terbuka", variant: "warning" },
  pending: { label: "Menunggu Anda", variant: "violet" },
  resolved: { label: "Selesai", variant: "success" },
  closed: { label: "Ditutup", variant: "neutral" },
};

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

export default function SupportThreadPage({ id }: Props) {
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [attachment, setAttachment] = useState<File | null>(null);
  const attachInputRef = useRef<HTMLInputElement | null>(null);
  const [escalating, setEscalating] = useState(false);
  const [rating, setRating] = useState(0);
  const [csatComment, setCsatComment] = useState("");
  const [csatSending, setCsatSending] = useState(false);

  const cursorRef = useRef<string>(new Date(0).toISOString());
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const esRef = useRef<EventSource | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const upsert = useCallback((incoming: Message[]) => {
    if (incoming.length === 0) return;
    setMessages((prev) => {
      const map = new Map((prev ?? []).map((m) => [m.id, m]));
      for (const m of incoming) {
        map.set(m.id, m);
        if (m.createdAt > cursorRef.current) cursorRef.current = m.createdAt;
      }
      return Array.from(map.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    });
  }, []);

  const loadThread = useCallback(async () => {
    const r = await fetch(`/api/support/tickets/${id}`);
    const j = await r.json();
    if (!j.ok) {
      setMessages([]);
      return;
    }
    setTicket(j.data.ticket);
    const rows: Message[] = j.data.messages;
    cursorRef.current =
      rows.length > 0 ? rows[rows.length - 1].createdAt : new Date(0).toISOString();
    setMessages(rows);
  }, [id]);

  const refreshMeta = useCallback(async () => {
    const r = await fetch(`/api/support/tickets/${id}`);
    const j = await r.json();
    if (j.ok) {
      setTicket(j.data.ticket);
      upsert(j.data.messages);
    }
  }, [id, upsert]);

  const startPolling = useCallback(() => {
    if (pollRef.current) return;
    pollRef.current = setInterval(async () => {
      const r = await fetch(`/api/support/tickets/${id}/messages?after=${encodeURIComponent(cursorRef.current)}`);
      const j = await r.json();
      if (j.ok) upsert(j.data.messages);
    }, 4000);
  }, [id, upsert]);

  useEffect(() => {
    void loadThread();
  }, [loadThread]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") {
      startPolling();
      return;
    }
    const es = new EventSource(`/api/support/tickets/${id}/stream`);
    esRef.current = es;
    es.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as { type: string; message: Message };
        if (parsed.type === "message") upsert([parsed.message]);
      } catch {
        return;
      }
    };
    es.onerror = () => {
      es.close();
      esRef.current = null;
      startPolling();
    };
    return () => {
      es.close();
      esRef.current = null;
    };
  }, [id, upsert, startPolling]);

  useEffect(() => {
    const meta = setInterval(() => {
      void refreshMeta();
    }, 8000);
    return () => clearInterval(meta);
  }, [refreshMeta]);

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async () => {
    const text = input.trim();
    if (!text && !attachment) return;
    setSending(true);
    try {
      let r: Response;
      if (attachment) {
        const fd = new FormData();
        fd.append("body", text);
        fd.append("attachments", attachment);
        r = await fetch(`/api/support/tickets/${id}/messages`, { method: "POST", body: fd });
      } else {
        r = await fetch(`/api/support/tickets/${id}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body: text }),
        });
      }
      const j = await r.json();
      if (!j.ok) {
        toast.error(j.error?.message ?? "Gagal mengirim pesan");
        return;
      }
      upsert([j.data.message]);
      setInput("");
      setAttachment(null);
      if (attachInputRef.current) attachInputRef.current.value = "";
    } finally {
      setSending(false);
    }
  };

  const escalate = async () => {
    setEscalating(true);
    try {
      const r = await fetch(`/api/support/tickets/${id}/escalate`, { method: "POST" });
      const j = await r.json();
      if (!j.ok) {
        toast.error(j.error?.message ?? "Gagal menghubungi CS");
        return;
      }
      toast.success("Tiket dialihkan ke Customer Service");
      await refreshMeta();
    } finally {
      setEscalating(false);
    }
  };

  const submitCsat = async () => {
    if (rating < 1) {
      toast.error("Pilih rating terlebih dahulu");
      return;
    }
    setCsatSending(true);
    try {
      const r = await fetch(`/api/support/tickets/${id}/csat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, comment: csatComment.trim() || undefined }),
      });
      const j = await r.json();
      if (!j.ok) {
        toast.error(j.error?.message ?? "Gagal mengirim penilaian");
        return;
      }
      toast.success("Terima kasih atas penilaian Anda");
      await refreshMeta();
    } finally {
      setCsatSending(false);
    }
  };

  const badge = ticket ? STATUS_BADGE[ticket.status] : null;
  const canReply = ticket ? ticket.status !== "closed" : false;
  const showCsat = ticket ? ticket.status === "resolved" && !ticket.csat : false;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div>
        <Link
          href="/dashboard/support"
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-navy-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Semua tiket
        </Link>
      </div>

      {ticket === null || messages === null ? (
        <Card variant="glass" className="p-6">
          <Skeleton className="h-6 w-2/3" />
          <div className="mt-4 space-y-3">
            <Skeleton className="h-16 w-3/4" />
            <Skeleton className="ml-auto h-16 w-3/4" />
          </div>
        </Card>
      ) : (
        <>
          <Card variant="glass" className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-semibold text-navy-900">{ticket.subject}</h2>
                <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-400">{ticket.ticketNo}</p>
              </div>
              {badge && <Badge variant={badge.variant}>{badge.label}</Badge>}
            </div>
          </Card>

          <Card variant="glass" className="flex max-h-[60vh] flex-col overflow-y-auto p-4">
            {messages.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">Belum ada pesan.</p>
            ) : (
              <div className="space-y-3">
                {messages.map((m) => {
                  const mine = m.senderRole === "user";
                  return (
                    <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                      <div
                        className={cn(
                          "max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm",
                          mine
                            ? "bg-accent2-600 text-white"
                            : "bg-white text-navy-900 ring-1 ring-zinc-200"
                        )}
                      >
                        {!mine && (
                          <div className="mb-1 flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                            {m.senderRole === "bot" ? (
                              <>
                                <Bot className="h-3 w-3" />
                                Asisten
                              </>
                            ) : (
                              <>
                                <Headset className="h-3 w-3" />
                                Customer Service
                              </>
                            )}
                          </div>
                        )}
                        {m.pending && !m.body ? (
                          <div className="flex items-center gap-1 py-1">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-300" />
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-300 [animation-delay:150ms]" />
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-300 [animation-delay:300ms]" />
                          </div>
                        ) : (
                          <p className="whitespace-pre-wrap break-words">{m.body}</p>
                        )}
                        {m.attachments.length > 0 && (
                          <div className="mt-2 space-y-1">
                            {m.attachments.map((a) => (
                              <a
                                key={a.fileKey}
                                href={`/api/files/${a.fileKey}`}
                                target="_blank"
                                rel="noreferrer"
                                className={cn(
                                  "flex items-center gap-1.5 text-xs underline-offset-2 hover:underline",
                                  mine ? "text-white/90" : "text-accent2-700"
                                )}
                              >
                                <Paperclip className="h-3 w-3" />
                                <span className="truncate">{a.name}</span>
                              </a>
                            ))}
                          </div>
                        )}
                        <p
                          className={cn(
                            "mt-1 text-[10px] tabular-nums",
                            mine ? "text-white/70" : "text-slate-400"
                          )}
                        >
                          {formatTime(m.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>
            )}
          </Card>

          {ticket.status === "bot" && (
            <Card variant="muted" className="flex items-center justify-between gap-3 p-3">
              <p className="text-xs text-slate-500">Butuh bantuan dari petugas kami?</p>
              <Button variant="outline" size="sm" onClick={escalate} disabled={escalating}>
                <Headset className="mr-1.5 h-3.5 w-3.5" />
                {escalating ? "Menghubungkan…" : "Hubungi CS"}
              </Button>
            </Card>
          )}

          {showCsat && (
            <Card variant="glass" className="space-y-3 p-4">
              <p className="text-sm font-medium text-navy-900">Seberapa puas Anda dengan bantuan ini?</p>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} bintang`}>
                    <Star
                      className={cn(
                        "h-6 w-6 transition-colors",
                        n <= rating ? "fill-amber-400 text-amber-400" : "text-slate-300"
                      )}
                    />
                  </button>
                ))}
              </div>
              <Textarea
                value={csatComment}
                onChange={(e) => setCsatComment(e.target.value)}
                placeholder="Komentar (opsional)"
                className="min-h-[70px]"
              />
              <Button variant="clay" size="sm" onClick={submitCsat} disabled={csatSending}>
                {csatSending ? "Mengirim…" : "Kirim penilaian"}
              </Button>
            </Card>
          )}

          {canReply && (
            <Card variant="glass" className="space-y-2 p-3">
              {attachment && (
                <span className="inline-flex max-w-[16rem] items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
                  <Paperclip className="h-3 w-3 shrink-0" />
                  <span className="truncate">{attachment.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachment(null);
                      if (attachInputRef.current) attachInputRef.current.value = "";
                    }}
                    aria-label="Hapus lampiran"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
              <div className="flex items-end gap-2">
                <input
                  ref={attachInputRef}
                  type="file"
                  accept="image/png,image/jpeg,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    if (!f) return;
                    if (!ATTACH_ALLOWED.includes(f.type)) {
                      toast.error("Hanya gambar (JPG/PNG) atau PDF");
                      return;
                    }
                    if (f.size > 5 * 1024 * 1024) {
                      toast.error("Ukuran file maksimal 5MB");
                      return;
                    }
                    setAttachment(f);
                  }}
                />
                <button
                  type="button"
                  onClick={() => attachInputRef.current?.click()}
                  className="shrink-0 rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500 transition-colors hover:bg-slate-50"
                  aria-label="Lampirkan file"
                >
                  <Paperclip className="h-4 w-4" />
                </button>
                <Textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  placeholder="Tulis pesan…"
                  className="min-h-[48px] flex-1 resize-none"
                />
                <Button
                  variant="clay"
                  size="icon"
                  onClick={send}
                  disabled={sending || (!input.trim() && !attachment)}
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

SupportThreadPage.getLayout = withDashboardLayout("Tiket dukungan");
