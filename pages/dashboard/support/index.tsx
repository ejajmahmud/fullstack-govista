import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { AuthGuards } from "@/lib/auth/guards";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { LifeBuoy, Plus, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import { SUPPORT_TICKET_CATEGORIES } from "@/lib/db/types";
import type { SupportTicketCategory, SupportTicketStatus } from "@/lib/db/types";
import toast from "react-hot-toast";

type Ticket = {
  id: string;
  ticketNo: string;
  subject: string;
  category: SupportTicketCategory;
  status: SupportTicketStatus;
  priority: string;
  lastMessageAt: string;
  createdAt: string;
};

type Props = { email: string; name: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await AuthGuards.getSession(ctx.req, ctx.res);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (session.user.role !== "user") {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  return { props: { email: session.user.email ?? "", name: session.user.name ?? "" } };
};

const CATEGORY_LABELS: Record<SupportTicketCategory, string> = {
  akun_login: "Akun & Login",
  pembayaran: "Pembayaran",
  kyc: "KYC & Verifikasi",
  langganan_produk: "Langganan & Produk",
  lainnya: "Lainnya",
};

const STATUS_BADGE: Record<SupportTicketStatus, { label: string; variant: BadgeProps["variant"] }> = {
  bot: { label: "Asisten", variant: "info" },
  open: { label: "Terbuka", variant: "warning" },
  pending: { label: "Menunggu Anda", variant: "violet" },
  resolved: { label: "Selesai", variant: "success" },
  closed: { label: "Ditutup", variant: "neutral" },
};

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function SupportListPage() {
  const router = useRouter();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<SupportTicketCategory>("lainnya");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setTickets(null);
    const r = await fetch("/api/support/tickets");
    const j = await r.json();
    setTickets(j.ok ? j.data.items : []);
  };

  useEffect(() => {
    void load();
  }, []);

  const submit = async () => {
    if (!subject.trim() || !body.trim()) {
      toast.error("Subjek dan pesan wajib diisi");
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch("/api/support/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: subject.trim(), category, body: body.trim() }),
      });
      const j = await r.json();
      if (!j.ok) {
        toast.error(j.error?.message ?? "Gagal membuat tiket");
        return;
      }
      setOpen(false);
      setSubject("");
      setBody("");
      setCategory("lainnya");
      void router.push(`/dashboard/support/${j.data.ticketId}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-accent2-600">Bantuan</p>
          <h2 className="mt-1 text-display-sm text-navy-900">Tiket dukungan</h2>
          <p className="mt-2 text-sm text-slate-500">
            Ajukan pertanyaan atau kendala. Asisten menjawab lebih dulu, lalu bisa dialihkan ke Customer Service.
          </p>
        </div>
        <Button variant="clay" onClick={() => setOpen(true)}>
          <Plus className="mr-1.5 h-4 w-4" />
          Buat tiket
        </Button>
      </div>

      {tickets === null ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : tickets.length === 0 ? (
        <Card variant="muted" className="p-12 text-center">
          <LifeBuoy className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm text-slate-500">Belum ada tiket. Buat tiket untuk memulai.</p>
          <Button variant="clay" className="mt-4" onClick={() => setOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Buat tiket
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => {
            const badge = STATUS_BADGE[t.status];
            return (
              <Link key={t.id} href={`/dashboard/support/${t.id}`} className="block">
                <Card variant="glass" interactive className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-navy-900">{t.subject}</p>
                      <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono tabular-nums">{t.ticketNo}</span>
                        <span className="text-slate-300">·</span>
                        <span>{CATEGORY_LABELS[t.category]}</span>
                      </p>
                    </div>
                    <Badge variant={badge.variant} className="shrink-0">
                      {badge.label}
                    </Badge>
                  </div>
                  <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400">
                    <MessageSquare className="h-3 w-3" />
                    <span>Pesan terakhir {formatDateTime(t.lastMessageAt)}</span>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Buat tiket baru</DialogTitle>
            <DialogDescription>
              Jelaskan kendala Anda sejelas mungkin agar cepat kami bantu.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600">Subjek</label>
              <Input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Contoh: Tidak bisa masuk ke akun"
                maxLength={140}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600">Kategori</label>
              <div className="flex flex-wrap gap-2">
                {SUPPORT_TICKET_CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition-colors",
                      category === c
                        ? "bg-navy-900 text-white ring-navy-900"
                        : "bg-white text-slate-600 ring-zinc-200 hover:bg-zinc-50"
                    )}
                  >
                    {CATEGORY_LABELS[c]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600">Pesan</label>
              <Textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Tuliskan detail kendala Anda…"
                className="min-h-[120px]"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={submitting}>
              Batal
            </Button>
            <Button variant="clay" onClick={submit} disabled={submitting}>
              {submitting ? "Mengirim…" : "Kirim tiket"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

SupportListPage.getLayout = withDashboardLayout("Bantuan");
