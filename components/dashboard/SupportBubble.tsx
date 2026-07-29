import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { useSession } from "next-auth/react";
import { MessageCircle, X, Send, LifeBuoy, Paperclip } from "lucide-react";
import { cn } from "@/lib/utils";

type Attachment = { fileKey: string; mime: string; name: string; size: number };
type Msg = {
  id: string;
  senderRole: string;
  body: string;
  attachments?: Attachment[];
  createdAt: string;
  pending?: boolean;
};
type Ticket = { id: string; status: string; subject: string };

const ACTIVE = new Set(["bot", "open", "pending"]);

/**
 * Floating live-chat widget for clients (bottom-right). Reuses the support
 * ticket + message APIs (incl. attachments); near-real-time via polling.
 */
export function SupportBubble() {
  const { data: session } = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const lastTs = useRef<string | null>(null);

  const isClient = session?.user?.role === "user";

  const applyMessages = (msgs: Msg[]) => {
    setMessages(msgs);
    lastTs.current = msgs.length ? msgs[msgs.length - 1].createdAt : null;
  };

  const loadThread = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/support/tickets");
      const j = await r.json();
      const items: Ticket[] = j.ok ? j.data.items : [];
      const active = items.find((t) => ACTIVE.has(t.status));
      if (active) {
        setTicket({ id: active.id, status: active.status, subject: active.subject });
        const mr = await fetch(`/api/support/tickets/${active.id}/messages`);
        const mj = await mr.json();
        applyMessages(mj.ok ? mj.data.messages : []);
      } else {
        setTicket(null);
        applyMessages([]);
      }
    } catch {
      // keep current state on hiccup
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open && isClient) void loadThread();
  }, [open, isClient, loadThread]);

  useEffect(() => {
    if (!open || !ticket) return;
    const iv = setInterval(async () => {
      try {
        const after = lastTs.current ? `?after=${encodeURIComponent(lastTs.current)}` : "";
        const r = await fetch(`/api/support/tickets/${ticket.id}/messages${after}`);
        const j = await r.json();
        const fresh: Msg[] = j.ok ? j.data.messages : [];
        if (fresh.length) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const add = fresh.filter((m) => !seen.has(m.id));
            return add.length ? [...prev, ...add] : prev;
          });
          lastTs.current = fresh[fresh.length - 1].createdAt;
        }
      } catch {
        // ignore transient poll errors
      }
    }, 3500);
    return () => clearInterval(iv);
  }, [open, ticket]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading, open]);

  const ensureTicket = async (fallbackBody: string): Promise<string | null> => {
    if (ticket) return ticket.id;
    const r = await fetch("/api/support/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject: fallbackBody.slice(0, 80) || "Live chat", category: "lainnya", body: fallbackBody || "Halo, saya butuh bantuan." }),
    });
    const j = await r.json();
    if (!j.ok) return null;
    const tid = j.data.ticketId as string;
    setTicket({ id: tid, status: j.data.status, subject: fallbackBody.slice(0, 80) || "Live chat" });
    return tid;
  };

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setSending(true);
    setInput("");
    try {
      if (!ticket) {
        const tid = await ensureTicket(text);
        if (tid) {
          const mr = await fetch(`/api/support/tickets/${tid}/messages`);
          const mj = await mr.json();
          applyMessages(mj.ok ? mj.data.messages : []);
        } else {
          setInput(text);
        }
      } else {
        const optimistic: Msg = {
          id: `tmp-${Date.now()}`,
          senderRole: "user",
          body: text,
          createdAt: new Date().toISOString(),
          pending: true,
        };
        setMessages((prev) => [...prev, optimistic]);
        const r = await fetch(`/api/support/tickets/${ticket.id}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body: text }),
        });
        const j = await r.json();
        if (j.ok) {
          const real = j.data.message as Msg;
          setMessages((prev) => prev.map((m) => (m.id === optimistic.id ? real : m)));
          lastTs.current = real.createdAt;
        } else {
          setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
          setInput(text);
        }
      }
    } finally {
      setSending(false);
    }
  };

  const sendFile = async (file: File) => {
    if (sending) return;
    setSending(true);
    const text = input.trim();
    try {
      const tid = await ensureTicket(text);
      if (!tid) return;
      const fd = new FormData();
      fd.append("body", text);
      fd.append("attachments", file);
      const r = await fetch(`/api/support/tickets/${tid}/messages`, { method: "POST", body: fd });
      const j = await r.json();
      if (j.ok) {
        setInput("");
        const mr = await fetch(`/api/support/tickets/${tid}/messages`);
        const mj = await mr.json();
        applyMessages(mj.ok ? mj.data.messages : []);
      }
    } finally {
      setSending(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  if (!isClient) return null;
  if (router.pathname.startsWith("/dashboard/support")) return null;

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 print:hidden">
      {open && (
        <div className="flex h-[28rem] max-h-[calc(100vh-7rem)] w-[22rem] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_20px_60px_-15px_rgb(15_23_42/0.3)]">
          <div className="clay-navy flex items-center gap-2.5 px-4 py-3 text-white">
            <LifeBuoy className="h-5 w-5" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Bantuan govista</p>
              <p className="text-[11px] text-white/70">Kami balas secepatnya</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Tutup" className="rounded-lg p-1 hover:bg-white/15">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-2.5 overflow-y-auto bg-slate-50/60 px-3 py-3">
            {loading && messages.length === 0 ? (
              <p className="mt-6 text-center text-xs text-slate-400">Memuat…</p>
            ) : messages.length === 0 ? (
              <div className="mt-6 text-center">
                <div className="clay-accent mx-auto flex h-11 w-11 items-center justify-center rounded-2xl">
                  <MessageCircle className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-medium text-navy-900">Halo! 👋</p>
                <p className="mt-1 px-4 text-xs text-slate-500">
                  Ada yang bisa kami bantu soal KYC, pembelian, atau langganan? Ketik pesan atau lampirkan file.
                </p>
              </div>
            ) : (
              messages.map((m) => {
                const mine = m.senderRole === "user";
                return (
                  <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                    <div
                      className={cn(
                        "max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm",
                        mine ? "clay-navy text-white" : "border border-zinc-200 bg-white text-slate-800",
                        m.pending && "opacity-60"
                      )}
                    >
                      {!mine && (
                        <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-accent2-600">
                          {m.senderRole === "bot" ? "Asisten" : "CS"}
                        </span>
                      )}
                      {m.body}
                      {m.attachments && m.attachments.length > 0 && (
                        <div className="mt-1.5 space-y-1.5">
                          {m.attachments.map((a) =>
                            a.mime.startsWith("image/") ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <a key={a.fileKey} href={`/api/files/${a.fileKey}`} target="_blank" rel="noreferrer" className="block">
                                <img src={`/api/files/${a.fileKey}`} alt={a.name} className="max-h-40 rounded-lg border border-black/10" />
                              </a>
                            ) : (
                              <a
                                key={a.fileKey}
                                href={`/api/files/${a.fileKey}`}
                                target="_blank"
                                rel="noreferrer"
                                className={cn("flex items-center gap-1 text-xs underline", mine ? "text-white/90" : "text-accent2-700")}
                              >
                                <Paperclip className="h-3 w-3" /> {a.name}
                              </a>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center gap-2 border-t border-zinc-100 bg-white px-3 py-2.5">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void sendFile(f);
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={sending}
              aria-label="Lampirkan file"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 disabled:opacity-40"
            >
              <Paperclip className="h-4 w-4" />
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              placeholder="Ketik pesan…"
              className="h-10 flex-1 rounded-xl border border-zinc-200 bg-slate-50 px-3 text-sm outline-none focus:border-accent2-400"
            />
            <button
              type="button"
              onClick={() => void send()}
              disabled={sending || !input.trim()}
              aria-label="Kirim"
              className="clay-navy flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Tutup chat" : "Buka chat bantuan"}
        aria-expanded={open}
        className="clay-navy flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </div>
  );
}
