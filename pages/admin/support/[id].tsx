import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import toast from "react-hot-toast";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal } from "@/components/ui/Reveal";
import { CannedReplyPicker } from "@/components/support/CannedReplyPicker";
import { ArrowLeft, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SupportTicketCategory, SupportTicketStatus } from "@/lib/db/types";

type Attachment = { fileKey: string; mime: string; name: string; size: number };
type Message = {
  id: string;
  senderRole: "user" | "bot" | "staff";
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
  category: SupportTicketCategory;
  status: SupportTicketStatus;
  priority: "low" | "normal" | "high";
  assignedTo: string | null;
  assignedToName: string | null;
  clientName: string;
  botEnded: boolean;
  csat: { rating: number; comment: string | null } | null;
  createdAt: string;
  lastMessageAt: string;
};
type StaffOption = { id: string; fullName: string };

type Props = { ticketId: string; viewerId: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "tickets.handle");
  if (!result.allowed) return { redirect: result.redirect };
  const id = ctx.params?.id;
  if (typeof id !== "string") return { notFound: true };
  return { props: { ticketId: id, viewerId: result.viewer.id } };
};

const CATEGORY_LABEL: Record<SupportTicketCategory, string> = {
  akun_login: "Akun & Login",
  pembayaran: "Pembayaran",
  kyc: "KYC & Verifikasi",
  langganan_produk: "Langganan & Produk",
  lainnya: "Lainnya",
};

const STATUS_ACTIONS: { key: "open" | "pending" | "resolved" | "closed"; label: string }[] = [
  { key: "open", label: "Open" },
  { key: "pending", label: "Pending" },
  { key: "resolved", label: "Selesai" },
  { key: "closed", label: "Tutup" },
];

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
export default function AdminSupportThreadPage({ ticketId, viewerId }: Props) {
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const cursorRef = useRef<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const mergeMessages = useCallback((incoming: Message[]) => {
    setMessages((prev) => {
      const base = prev ?? [];
      const byId = new Map(base.map((m) => [m.id, m]));
      incoming.forEach((m) => byId.set(m.id, m));
      const merged = Array.from(byId.values()).sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      const last = merged[merged.length - 1];
      if (last) cursorRef.current = last.createdAt;
      return merged;
    });
  }, []);

  const loadThread = useCallback(async () => {
    const res = await fetch(`/api/support/tickets/${ticketId}`);
    const json = await res.json();
    if (!json.ok) {
      toast.error(json.error?.message ?? "Gagal memuat tiket");
      setMessages([]);
      return;
    }
    setTicket(json.data.ticket);
    const msgs = json.data.messages as Message[];
    setMessages(msgs);
    const last = msgs[msgs.length - 1];
    cursorRef.current = last ? last.createdAt : null;
  }, [ticketId]);

  useEffect(() => {
    loadThread();
  }, [loadThread]);

  useEffect(() => {
    fetch("/api/admin/users?role=customer_service")
      .then((r) => r.json())
      .then((j) => {
        const rows = (j.ok ? j.data.items : []) as { id: string; fullName: string }[];
        setStaff(rows.map((u) => ({ id: u.id, fullName: u.fullName })));
      })
      .catch(() => setStaff([]));
  }, []);

  useEffect(() => {
    if (messages === null) return;
    let source: EventSource | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    const startPolling = () => {
      if (poll) return;
      poll = setInterval(async () => {
        const after = cursorRef.current ? `?after=${encodeURIComponent(cursorRef.current)}` : "";
        const res = await fetch(`/api/support/tickets/${ticketId}/messages${after}`);
        const json = await res.json();
        if (json.ok) mergeMessages(json.data.messages as Message[]);
      }, 4000);
    };
    try {
      source = new EventSource(`/api/support/tickets/${ticketId}/stream`);
      source.onmessage = (ev) => {
        try {
          const payload = JSON.parse(ev.data);
          if (payload.type === "message") mergeMessages([payload.message as Message]);
        } catch {
          /* ignore */
        }
      };
      source.onerror = () => {
        source?.close();
        source = null;
        startPolling();
      };
    } catch {
      startPolling();
    }
    return () => {
      source?.close();
      if (poll) clearInterval(poll);
    };
  }, [messages === null, ticketId, mergeMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function sendReply() {
    const text = draft.trim();
    if (!text) return;
    setSending(true);
    try {
      const res = await fetch(`/api/support/tickets/${ticketId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text }),
      });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Gagal mengirim balasan");
        return;
      }
      mergeMessages([json.data.message as Message]);
      setDraft("");
    } finally {
      setSending(false);
    }
  }

  async function assign(staffId: string) {
    const res = await fetch(`/api/admin/support/tickets/${ticketId}/assign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ staffId }),
    });
    const json = await res.json();
    if (!json.ok) {
      toast.error(json.error?.message ?? "Gagal menugaskan");
      return;
    }
    toast.success("Tiket ditugaskan");
    loadThread();
  }

  async function changeStatus(status: string) {
    const res = await fetch(`/api/admin/support/tickets/${ticketId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    if (!json.ok) {
      toast.error(json.error?.message ?? "Gagal mengubah status");
      return;
    }
    toast.success("Status diperbarui");
    loadThread();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Link
        href="/admin/support"
        className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-navy-900"
      >
        <ArrowLeft className="h-4 w-4" /> Antrian
      </Link>

      {ticket === null ? (
        <Skeleton className="h-24 w-full" />
      ) : (
        <Reveal>
          <Card variant="glass" className="space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-navy-900">{ticket.subject}</h2>
                <p className="text-xs text-slate-500">
                  {ticket.ticketNo} · {ticket.clientName} · {CATEGORY_LABEL[ticket.category]}
                </p>
              </div>
              <Badge variant="navy">{ticket.status}</Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={ticket.assignedTo ?? ""}
                onChange={(e) => e.target.value && assign(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700"
              >
                <option value="">Belum ditugaskan</option>
                <option value={viewerId}>Tugaskan ke saya</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </select>
              {STATUS_ACTIONS.map((a) => (
                <button
                  key={a.key}
                  onClick={() => changeStatus(a.key)}
                  className={cn(
                    "rounded-xl border px-3 py-1.5 text-sm transition-colors",
                    ticket.status === a.key
                      ? "border-navy-900 bg-navy-900 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  )}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </Card>
        </Reveal>
      )}

      <Card variant="glass" className="flex h-[60vh] flex-col p-0">
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages === null ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-2/3" />
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">Belum ada pesan.</div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={cn("flex", m.senderRole === "staff" ? "justify-end" : "justify-start")}
              >
                <div
                  className={cn(
                    "max-w-[80%] rounded-2xl px-3 py-2 text-sm",
                    m.senderRole === "staff"
                      ? "bg-navy-900 text-white"
                      : m.senderRole === "bot"
                      ? "bg-violet-50 text-violet-900 ring-1 ring-violet-100"
                      : "bg-white text-slate-800 ring-1 ring-slate-100"
                  )}
                >
                  {m.body && <p className="whitespace-pre-wrap">{m.body}</p>}
                  {m.attachments.map((a) => (
                    <a
                      key={a.fileKey}
                      href={`/api/files/${a.fileKey}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 block truncate text-xs underline"
                    >
                      {a.name}
                    </a>
                  ))}
                  <p
                    className={cn(
                      "mt-1 text-[10px]",
                      m.senderRole === "staff" ? "text-white/60" : "text-slate-400"
                    )}
                  >
                    {m.pending ? "mengetik…" : formatTime(m.createdAt)}
                  </p>
                </div>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        <div className="border-t border-slate-100 p-3">
          <div className="mb-2 flex items-center justify-end">
            <CannedReplyPicker
              onInsert={(body) => setDraft((d) => (d ? d + "\n\n" + body : body))}
            />
          </div>
          <div className="flex items-end gap-2">
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Tulis balasan…"
              rows={2}
              className="flex-1 resize-none"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendReply();
                }
              }}
            />
            <button
              onClick={sendReply}
              disabled={sending || !draft.trim()}
              className="shrink-0 rounded-xl bg-navy-900 px-3 py-2.5 text-white transition-colors hover:bg-navy-800 disabled:opacity-50"
              aria-label="Kirim"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      </Card>
    </div>
  );
}

AdminSupportThreadPage.getLayout = withDashboardLayout("Tiket Support");
