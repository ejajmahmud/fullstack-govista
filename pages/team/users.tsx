import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { Users } from "lucide-react";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

type Agent = {
  id: string;
  fullName: string;
  email: string;
  referralCode: string | null;
  clientCount: number;
  salesCount: number;
  salesGross: number;
};
type Client = {
  id: string;
  fullName: string;
  email: string;
  status: string;
  agentName: string | null;
  direct: boolean;
  createdAt: string;
};

const idr = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);
const date = (iso: string) => new Date(iso).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });

const STATUS_LABEL: Record<string, string> = {
  pending_questionnaire: "Kuesioner",
  pending_activation: "Aktivasi",
  pending_onboarding: "Onboarding",
  pending_kyc_review: "Review KYC",
  active: "Aktif",
  kyc_rejected: "KYC ditolak",
  suspended: "Ditangguhkan",
};

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "team.read");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName } };
};

function EmptyRow({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center gap-2 p-10 text-center">
      <Users className="h-8 w-8 text-slate-300" />
      <p className="text-sm text-slate-500">{label}</p>
    </div>
  );
}

function TeamUsers() {
  const [tab, setTab] = useState<"agent" | "client">("agent");
  const [agents, setAgents] = useState<Agent[] | null>(null);
  const [clients, setClients] = useState<Client[] | null>(null);

  useEffect(() => {
    if (tab === "agent" && agents === null) {
      fetch("/api/team/agents").then((r) => r.json()).then((j) => setAgents(j.ok ? j.data.items : []));
    }
    if (tab === "client" && clients === null) {
      fetch("/api/team/users").then((r) => r.json()).then((j) => setClients(j.ok ? j.data.items : []));
    }
  }, [tab, agents, clients]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-navy-900">Manajemen User</h1>
        <p className="text-xs text-slate-500">Agent Anda dan klien yang mereka bawa, termasuk klien direct.</p>
      </div>

      <div className="flex gap-2" role="tablist">
        {(["agent", "client"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition ${tab === t ? "clay-navy text-white" : "bg-white/70 text-slate-600 hover:text-navy-900"}`}
          >
            {t === "agent" ? "Agent" : "Klien"}
          </button>
        ))}
      </div>

      {tab === "agent" ? (
        <Card variant="glass" className="overflow-x-auto p-0">
          {agents === null ? (
            <div className="space-y-2 p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
          ) : agents.length === 0 ? (
            <EmptyRow label="Belum ada agent di bawah koordinasi Anda." />
          ) : (
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-4 py-3">Agent</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3 text-right">Klien</th>
                  <th className="px-4 py-3 text-right">Transaksi</th>
                  <th className="px-4 py-3 text-right">Penjualan</th>
                </tr>
              </thead>
              <tbody>
                {agents.map((a) => (
                  <tr key={a.id} className="border-t border-white/60">
                    <td className="px-4 py-3 font-medium text-navy-900">{a.fullName}</td>
                    <td className="px-4 py-3 text-slate-500">{a.email}</td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">{a.referralCode ?? "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{a.clientCount}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{a.salesCount}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{idr(a.salesGross)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      ) : (
        <Card variant="glass" className="overflow-x-auto p-0">
          {clients === null ? (
            <div className="space-y-2 p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
          ) : clients.length === 0 ? (
            <EmptyRow label="Belum ada klien." />
          ) : (
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-4 py-3">Klien</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Agent</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Tanggal daftar</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => (
                  <tr key={c.id} className="border-t border-white/60">
                    <td className="px-4 py-3 font-medium text-navy-900">{c.fullName}</td>
                    <td className="px-4 py-3 text-slate-500">{c.email}</td>
                    <td className="px-4 py-3">
                      {c.direct ? (
                        <Badge variant="neutral">Direct / tanpa agent</Badge>
                      ) : (
                        <span className="text-slate-700">{c.agentName}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={c.status === "active" ? "success" : "warning"}>{STATUS_LABEL[c.status] ?? c.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{date(c.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}
    </div>
  );
}

TeamUsers.getLayout = withDashboardLayout("Manajemen User");
export default TeamUsers;
