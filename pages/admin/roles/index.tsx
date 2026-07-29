import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { UserCog, UserPlus, Users, ArrowLeftRight } from "lucide-react";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import toast from "react-hot-toast";

type Staff = {
  id: string;
  fullName: string;
  email: string;
  role: "agent" | "head_coordinator" | "customer_service" | "super_admin";
  status: string;
  referralCode: string | null;
  coordinatorName: string | null;
  createdAt: string;
};
type Coordinator = { id: string; fullName: string };

const ROLE_TABS = ["all", "agent", "head_coordinator", "customer_service", "super_admin"] as const;
const ROLE_LABEL: Record<string, string> = {
  agent: "Agent",
  head_coordinator: "Koordinator",
  customer_service: "CS",
  super_admin: "Super Admin",
};
const ROLE_BADGE: Record<string, "info" | "violet" | "success" | "navy"> = {
  agent: "info",
  head_coordinator: "violet",
  customer_service: "success",
  super_admin: "navy",
};

const selectCls =
  "clay-inset h-11 w-full rounded-xl bg-white px-3 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-accent2-400";

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "roles.manage");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName } };
};

function RolesPage() {
  const [role, setRole] = useState<(typeof ROLE_TABS)[number]>("all");
  const [q, setQ] = useState("");
  const [data, setData] = useState<{ items: Staff[]; coordinators: Coordinator[] } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ fullName: "", email: "", phone: "", role: "customer_service" as "customer_service" | "head_coordinator" });
  const [busy, setBusy] = useState(false);
  const [roleTarget, setRoleTarget] = useState<Staff | null>(null);
  const [roleForm, setRoleForm] = useState<{ role: Staff["role"] | "user"; headCoordinatorId: string }>({ role: "agent", headCoordinatorId: "" });
  const [transferTarget, setTransferTarget] = useState<Staff | null>(null);
  const [transferHc, setTransferHc] = useState("");

  const load = () => {
    setData(null);
    fetch(`/api/admin/roles?role=${role}&q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then((j) => setData(j.ok ? j.data : { items: [], coordinators: [] }));
  };

  useEffect(load, [role]);

  const submitCreate = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/roles/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      });
      const j = await res.json();
      if (j.ok) {
        toast.success("Staf dibuat — password sementara dikirim ke email");
        setCreateOpen(false);
        setCreateForm({ fullName: "", email: "", phone: "", role: "customer_service" });
        load();
      } else {
        toast.error(j.error?.message ?? "Gagal");
      }
    } finally {
      setBusy(false);
    }
  };

  const openRole = (s: Staff) => {
    setRoleTarget(s);
    setRoleForm({ role: s.role, headCoordinatorId: "" });
  };

  const submitRole = async () => {
    if (!roleTarget) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/roles/${roleTarget.id}/role`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: roleForm.role,
          headCoordinatorId: roleForm.role === "agent" ? roleForm.headCoordinatorId : undefined,
        }),
      });
      const j = await res.json();
      if (j.ok) {
        toast.success("Role diperbarui");
        setRoleTarget(null);
        load();
      } else {
        toast.error(j.error?.message ?? "Gagal");
      }
    } finally {
      setBusy(false);
    }
  };

  const submitTransfer = async () => {
    if (!transferTarget || !transferHc) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/roles/${transferTarget.id}/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ headCoordinatorId: transferHc }),
      });
      const j = await res.json();
      if (j.ok) {
        toast.success("Agent dipindahkan");
        setTransferTarget(null);
        setTransferHc("");
        load();
      } else {
        toast.error(j.error?.message ?? "Gagal");
      }
    } finally {
      setBusy(false);
    }
  };

  const coordinators = data?.coordinators ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-navy-900">
          <span className="clay-accent flex h-9 w-9 items-center justify-center rounded-xl">
            <UserCog className="h-4 w-4" />
          </span>
          <div>
            <h1 className="text-lg font-semibold">Role &amp; Staf</h1>
            <p className="text-xs text-slate-500">Kelola staf, ubah role, dan atur koordinator agent.</p>
          </div>
        </div>
        <Button variant="clay" onClick={() => setCreateOpen(true)}>
          <UserPlus className="mr-1.5 h-4 w-4" /> Tambah Staf
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {ROLE_TABS.map((t) => (
          <button
            key={t}
            onClick={() => setRole(t)}
            className={`rounded-xl px-3 py-1.5 text-sm font-medium transition ${role === t ? "clay-navy text-white" : "bg-white/70 text-slate-600 hover:text-navy-900"}`}
          >
            {t === "all" ? "Semua" : ROLE_LABEL[t]}
          </button>
        ))}
        <div className="ml-auto flex gap-2">
          <Input placeholder="Cari nama / email" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load()} className="w-52" />
          <Button variant="outline" onClick={load}>Cari</Button>
        </div>
      </div>

      <Card variant="glass" className="overflow-x-auto p-0">
        {data === null ? (
          <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
        ) : data.items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center">
            <Users className="h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">Belum ada staf pada filter ini.</p>
          </div>
        ) : (
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-3">Nama</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Koordinator</th>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((s) => (
                <tr key={s.id} className="border-t border-white/60">
                  <td className="px-4 py-3 font-medium text-navy-900">{s.fullName}</td>
                  <td className="px-4 py-3 text-slate-500">{s.email}</td>
                  <td className="px-4 py-3"><Badge variant={ROLE_BADGE[s.role]}>{ROLE_LABEL[s.role]}</Badge></td>
                  <td className="px-4 py-3 text-slate-500">{s.coordinatorName ?? "—"}</td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums">{s.referralCode ?? "—"}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <Button size="sm" variant="ghost" onClick={() => openRole(s)}>Ubah Role</Button>
                      {s.role === "agent" && (
                        <Button size="sm" variant="ghost" onClick={() => { setTransferTarget(s); setTransferHc(""); }}>
                          <ArrowLeftRight className="mr-1 h-3.5 w-3.5" /> Koordinator
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah staf</DialogTitle>
            <DialogDescription>Akun aktif dibuat, password sementara dikirim ke email staf.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label>Nama lengkap</Label><Input value={createForm.fullName} onChange={(e) => setCreateForm((s) => ({ ...s, fullName: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>Email</Label><Input type="email" value={createForm.email} onChange={(e) => setCreateForm((s) => ({ ...s, email: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>No. handphone</Label><Input value={createForm.phone} onChange={(e) => setCreateForm((s) => ({ ...s, phone: e.target.value }))} /></div>
            <div className="space-y-1.5">
              <Label>Role</Label>
              <select className={selectCls} value={createForm.role} onChange={(e) => setCreateForm((s) => ({ ...s, role: e.target.value as "customer_service" | "head_coordinator" }))}>
                <option value="customer_service">Customer Service</option>
                <option value="head_coordinator">Koordinator Sales</option>
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={busy}>Batal</Button>
            <Button variant="clay" onClick={submitCreate} disabled={busy}>{busy ? "Menyimpan…" : "Simpan"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(roleTarget)} onOpenChange={(o) => !o && setRoleTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ubah role</DialogTitle>
            <DialogDescription>{roleTarget?.fullName}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Role baru</Label>
              <select className={selectCls} value={roleForm.role} onChange={(e) => setRoleForm((s) => ({ ...s, role: e.target.value as Staff["role"] | "user" }))}>
                <option value="user">Klien</option>
                <option value="agent">Agent</option>
                <option value="head_coordinator">Koordinator Sales</option>
                <option value="customer_service">Customer Service</option>
                <option value="super_admin">Super Admin</option>
              </select>
            </div>
            {roleForm.role === "agent" && (
              <div className="space-y-1.5">
                <Label>Koordinator</Label>
                <select className={selectCls} value={roleForm.headCoordinatorId} onChange={(e) => setRoleForm((s) => ({ ...s, headCoordinatorId: e.target.value }))}>
                  <option value="">Pilih koordinator…</option>
                  {coordinators.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
                </select>
                <p className="text-xs text-slate-500">Agent wajib memiliki koordinator.</p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRoleTarget(null)} disabled={busy}>Batal</Button>
            <Button variant="clay" onClick={submitRole} disabled={busy || (roleForm.role === "agent" && !roleForm.headCoordinatorId)}>
              {busy ? "Menyimpan…" : "Simpan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(transferTarget)} onOpenChange={(o) => !o && setTransferTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pindah koordinator</DialogTitle>
            <DialogDescription>{transferTarget?.fullName} — penjualan lama tetap tercatat pada koordinator sebelumnya.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>Koordinator baru</Label>
            <select className={selectCls} value={transferHc} onChange={(e) => setTransferHc(e.target.value)}>
              <option value="">Pilih koordinator…</option>
              {coordinators.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
            </select>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setTransferTarget(null)} disabled={busy}>Batal</Button>
            <Button variant="clay" onClick={submitTransfer} disabled={busy || !transferHc}>{busy ? "Memindahkan…" : "Pindahkan"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

RolesPage.getLayout = withDashboardLayout("Role & Staf");
export default RolesPage;
