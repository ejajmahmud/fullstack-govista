import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { Users } from "lucide-react";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

type Client = { id: string; fullName: string; email: string; status: string; createdAt: string };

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
  const result = await PageGuards.requirePermission(ctx, "sales.read.own");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName } };
};

function SalesClients() {
  const [rows, setRows] = useState<Client[] | null>(null);

  useEffect(() => {
    fetch("/api/sales/clients").then((r) => r.json()).then((j) => setRows(j.ok ? j.data.items : []));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-navy-900">Klien Saya</h1>
        <p className="text-xs text-slate-500">Klien yang terdaftar melalui link referral Anda.</p>
      </div>

      <Card variant="glass" className="overflow-x-auto p-0">
        {rows === null ? (
          <div className="space-y-2 p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center">
            <Users className="h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">Belum ada klien. Bagikan link referral Anda untuk mulai.</p>
          </div>
        ) : (
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-3">Klien</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Tanggal daftar</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-t border-white/60">
                  <td className="px-4 py-3 font-medium text-navy-900">{c.fullName}</td>
                  <td className="px-4 py-3 text-slate-500">{c.email}</td>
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
    </div>
  );
}

SalesClients.getLayout = withDashboardLayout("Klien Saya");
export default SalesClients;
