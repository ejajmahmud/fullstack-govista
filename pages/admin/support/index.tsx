import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import toast from "react-hot-toast";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal } from "@/components/ui/Reveal";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { SupportTicketCategory, SupportTicketStatus } from "@/lib/db/types";
import { SUPPORT_TICKET_CATEGORIES } from "@/lib/db/types";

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
  createdAt: string;
  lastMessageAt: string;
  firstResponseOverdue: boolean;
  resolutionOverdue: boolean;
  unread: boolean;
};

type StaffOption = { id: string; fullName: string };

type Props = { viewerId: string; name: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "tickets.handle");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { viewerId: result.viewer.id, name: result.viewer.fullName } };
};

const CATEGORY_LABEL: Record<SupportTicketCategory, string> = {
  akun_login: "Akun & Login",
  pembayaran: "Pembayaran",
  kyc: "KYC & Verifikasi",
  langganan_produk: "Langganan & Produk",
  lainnya: "Lainnya",
};

const KANBAN_COLUMNS: { key: SupportTicketStatus; label: string }[] = [
  { key: "open", label: "Open" },
  { key: "pending", label: "Pending" },
  { key: "resolved", label: "Resolved" },
];

function ageLabel(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}j`;
  return `${Math.floor(hours / 24)}h`;
}
export default function AdminSupportPage({ viewerId }: Props) {
  const [view, setView] = useState<"kanban" | "table">("kanban");
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [q, setQ] = useState("");
  const [assignTarget, setAssignTarget] = useState<Ticket | null>(null);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    setTickets(null);
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    if (q.trim()) params.set("q", q.trim());
    let aborted = false;
    fetch(`/api/admin/support/tickets?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => {
        if (aborted) return;
        setTickets(j.ok ? j.data.items : []);
      });
    return () => {
      aborted = true;
    };
  }, [statusFilter, categoryFilter, q]);

  useEffect(() => load(), [load]);

  useEffect(() => {
    Promise.all([
      fetch("/api/admin/users?role=customer_service").then((r) => r.json()),
      fetch("/api/admin/users?role=super_admin").then((r) => r.json()),
    ])
      .then(([a, b]) => {
        const rows = [
          ...(a.ok ? a.data.items : []),
          ...(b.ok ? b.data.items : []),
        ] as { id: string; fullName: string }[];
        setStaff(rows.map((u) => ({ id: u.id, fullName: u.fullName })));
      })
      .catch(() => setStaff([]));
  }, []);

  const columns = useMemo(() => {
    const map: Record<string, Ticket[]> = { open: [], pending: [], resolved: [] };
    (tickets ?? []).forEach((t) => {
      if (map[t.status]) map[t.status].push(t);
    });
    return map;
  }, [tickets]);

  async function changeStatus(ticket: Ticket, status: string) {
    setBusyId(ticket.id);
    const res = await fetch(`/api/admin/support/tickets/${ticket.id}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    setBusyId(null);
    if (!json.ok) {
      toast.error(json.error?.message ?? "Gagal mengubah status");
      return;
    }
    toast.success("Status diperbarui");
    load();
  }

  async function assign(staffId: string) {
    if (!assignTarget) return;
    const res = await fetch(`/api/admin/support/tickets/${assignTarget.id}/assign`, {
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
    setAssignTarget(null);
    load();
  }

  return (
    <>
      <div className="mx-auto max-w-6xl space-y-6">
        <Reveal>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow">Admin · Support</p>
              <h2 className="mt-2 text-display-sm text-navy-900">Antrian Tiket</h2>
              <p className="mt-1.5 text-sm text-slate-500">
                Kelola tiket dukungan — tugaskan, ubah status, pantau SLA.
              </p>
            </div>
            <Link
              href="/admin/support/reports"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-navy-900 transition hover:bg-slate-50"
            >
              Laporan &amp; KPI CS →
            </Link>
          </div>
        </Reveal>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-xl bg-navy-900/5 p-1">
            {(["kanban", "table"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm transition-colors",
                  view === v ? "bg-navy-900 text-white" : "text-slate-600 hover:text-navy-900"
                )}
              >
                {v === "kanban" ? "Kanban" : "Tabel"}
              </button>
            ))}
          </div>
          <Input
            placeholder="Cari subjek/nomor/klien…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="sm:max-w-xs"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {[{ key: "all", label: "Semua kategori" }, ...SUPPORT_TICKET_CATEGORIES.map((c) => ({ key: c, label: CATEGORY_LABEL[c] }))].map((c) => (
            <button
              key={c.key}
              onClick={() => setCategoryFilter(c.key)}
              className={cn(
                "rounded-xl border px-3 py-1.5 text-sm transition-colors",
                categoryFilter === c.key
                  ? "border-ocean-600 bg-ocean-50 text-ocean-700"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              )}
            >
              {c.label}
            </button>
          ))}
        </div>

        {tickets === null ? (
          <div className="grid gap-4 md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-40 w-full" />
            ))}
          </div>
        ) : view === "kanban" ? (
          <div className="grid gap-4 md:grid-cols-3">
            {KANBAN_COLUMNS.map((col) => (
              <div key={col.key} className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-sm font-semibold text-navy-900">{col.label}</h3>
                  <Badge variant="neutral">{columns[col.key].length}</Badge>
                </div>
                {columns[col.key].length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                    Tidak ada tiket
                  </div>
                ) : (
                  columns[col.key].map((t) => (
                    <Card key={t.id} variant="glass" className="space-y-2 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/admin/support/${t.id}`}
                          className="min-w-0 flex-1 text-sm font-medium text-navy-900 hover:underline"
                        >
                          <span className="line-clamp-2">{t.subject}</span>
                        </Link>
                        {t.unread && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-ocean-500" />}
                      </div>
                      <p className="text-xs text-slate-500">
                        {t.clientName} · {CATEGORY_LABEL[t.category]} · {ageLabel(t.createdAt)}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {t.firstResponseOverdue && <Badge variant="danger">SLA respons</Badge>}
                        {t.resolutionOverdue && <Badge variant="warning">SLA selesai</Badge>}
                        {t.assignedToName && <Badge variant="info">{t.assignedToName}</Badge>}
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          onClick={() => setAssignTarget(t)}
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
                        >
                          Tugaskan
                        </button>
                        {col.key !== "pending" && (
                          <button
                            disabled={busyId === t.id}
                            onClick={() => changeStatus(t, "pending")}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                          >
                            Pending
                          </button>
                        )}
                        {col.key !== "open" && (
                          <button
                            disabled={busyId === t.id}
                            onClick={() => changeStatus(t, "open")}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                          >
                            Open
                          </button>
                        )}
                        {col.key !== "resolved" && (
                          <button
                            disabled={busyId === t.id}
                            onClick={() => changeStatus(t, "resolved")}
                            className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                          >
                            Selesai
                          </button>
                        )}
                      </div>
                    </Card>
                  ))
                )}
              </div>
            ))}
          </div>
        ) : (
          <Card variant="glass" className="overflow-hidden p-0">
            {tickets.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-500">Tidak ada tiket.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                      <th className="px-4 py-2 font-medium">Tiket</th>
                      <th className="px-4 py-2 font-medium">Klien</th>
                      <th className="px-4 py-2 font-medium">Kategori</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 font-medium">Umur</th>
                      <th className="px-4 py-2 font-medium">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tickets.map((t) => (
                      <tr key={t.id} className="border-b border-slate-50 hover:bg-slate-50/60">
                        <td className="px-4 py-2">
                          <Link href={`/admin/support/${t.id}`} className="font-medium text-navy-900 hover:underline">
                            {t.ticketNo}
                          </Link>
                          <p className="max-w-xs truncate text-xs text-slate-500">{t.subject}</p>
                        </td>
                        <td className="px-4 py-2 text-slate-600">{t.clientName}</td>
                        <td className="px-4 py-2 text-slate-600">{CATEGORY_LABEL[t.category]}</td>
                        <td className="px-4 py-2">
                          <Badge variant={t.firstResponseOverdue ? "danger" : "neutral"} dot={t.unread}>
                            {t.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-2 text-slate-500">{ageLabel(t.createdAt)}</td>
                        <td className="px-4 py-2">
                          <button
                            onClick={() => setAssignTarget(t)}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
                          >
                            Tugaskan
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}
      </div>

      <Dialog open={assignTarget !== null} onOpenChange={(o) => !o && setAssignTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tugaskan tiket</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <button
              onClick={() => assign(viewerId)}
              className="w-full rounded-xl border border-ocean-200 bg-ocean-50 px-3 py-2 text-left text-sm text-ocean-700 hover:bg-ocean-100"
            >
              Tugaskan ke saya
            </button>
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {staff.map((s) => (
                <button
                  key={s.id}
                  onClick={() => assign(s.id)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                >
                  {s.fullName}
                </button>
              ))}
              {staff.length === 0 && (
                <p className="px-1 py-2 text-xs text-slate-400">Daftar staff tidak tersedia.</p>
              )}
            </div>
          </div>
          <DialogFooter>
            <button
              onClick={() => setAssignTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

AdminSupportPage.getLayout = withDashboardLayout("Antrian Tiket");
