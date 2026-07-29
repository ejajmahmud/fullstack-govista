import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { Users, UserCircle, BarChart3, HandCoins, Wallet, Copy } from "lucide-react";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { agentRegisterUrl, clientRegisterUrl } from "@/lib/referralLinks";
import toast from "react-hot-toast";

const idr = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "team.read");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName } };
};

function TeamHome() {
  const [agents, setAgents] = useState<{ clientCount: number; salesCount: number; salesGross: number }[] | null>(null);
  const [comms, setComms] = useState<{ amount: number; status: string }[] | null>(null);
  const [referral, setReferral] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/team/agents").then((r) => r.json()).then((j) => setAgents(j.ok ? j.data.items : []));
    fetch("/api/team/commissions").then((r) => r.json()).then((j) => setComms(j.ok ? j.data.items : []));
    fetch("/api/team/summary").then((r) => r.json()).then((j) => setReferral(j.ok ? j.data.referralCode : "")).catch(() => setReferral(""));
  }, []);

  const agentLink = referral ? agentRegisterUrl(referral) : "";
  const clientLink = referral ? clientRegisterUrl(referral) : "";
  const copy = async (text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Link disalin");
    } catch {
      toast.error("Gagal menyalin");
    }
  };

  const loading = agents === null || comms === null;
  const agentCount = agents?.length ?? 0;
  const clientTotal = (agents ?? []).reduce((s, a) => s + a.clientCount, 0);
  const grossTotal = (agents ?? []).reduce((s, a) => s + a.salesGross, 0);
  const commPending = (comms ?? []).filter((c) => c.status === "pending" || c.status === "approved").reduce((s, c) => s + c.amount, 0);
  const commPaid = (comms ?? []).filter((c) => c.status === "paid").reduce((s, c) => s + c.amount, 0);

  const tiles = [
    { label: "Agent", value: String(agentCount), icon: Users },
    { label: "Klien", value: String(clientTotal), icon: UserCircle },
    { label: "Penjualan (gross)", value: idr(grossTotal), icon: BarChart3 },
    { label: "Komisi pending", value: idr(commPending), icon: HandCoins },
    { label: "Komisi dibayar", value: idr(commPaid), icon: Wallet },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-navy-900">Ringkasan Tim</h1>
        <p className="text-xs text-slate-500">Performa agent dan klien di bawah koordinasi Anda.</p>
      </div>

      {referral === null ? (
        <Skeleton className="h-44 w-full rounded-2xl" />
      ) : (
        <Card variant="glass" className="p-5">
          <p className="text-xs uppercase tracking-wide text-slate-400">Kode referral Anda</p>
          <p className="mt-2 font-mono text-2xl font-bold tracking-wider text-navy-900">{referral || "—"}</p>
          {referral ? (
            <>
              <div className="mt-4 space-y-3">
                <div>
                  <p className="text-xs font-medium text-slate-600">Link daftar Agent</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <code className="clay-inset min-w-0 flex-1 truncate rounded-xl bg-white px-3 py-2 text-xs text-slate-600">{agentLink}</code>
                    <Button variant="clay" size="sm" onClick={() => copy(agentLink)}>
                      <Copy className="mr-1.5 h-4 w-4" /> Salin
                    </Button>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-600">Link daftar Klien</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <code className="clay-inset min-w-0 flex-1 truncate rounded-xl bg-white px-3 py-2 text-xs text-slate-600">{clientLink}</code>
                    <Button variant="clay" size="sm" onClick={() => copy(clientLink)}>
                      <Copy className="mr-1.5 h-4 w-4" /> Salin
                    </Button>
                  </div>
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500">Agent yang daftar lewat link Agent otomatis di bawah koordinasi Anda. Klien lewat link Klien tercatat sebagai klien langsung (tanpa agent).</p>
            </>
          ) : (
            <p className="mt-3 text-xs text-slate-500">Kode referral belum tersedia. Muat ulang halaman untuk mencoba lagi.</p>
          )}
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {loading
          ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)
          : tiles.map((t) => {
              const Icon = t.icon;
              return (
                <Card key={t.label} variant="glass" className="p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs uppercase tracking-wide text-slate-400">{t.label}</p>
                    <span className="clay-accent flex h-8 w-8 items-center justify-center rounded-lg">
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-3 text-2xl font-semibold tabular-nums text-navy-900">{t.value}</p>
                </Card>
              );
            })}
      </div>
    </div>
  );
}

TeamHome.getLayout = withDashboardLayout("Ringkasan Tim");
export default TeamHome;
