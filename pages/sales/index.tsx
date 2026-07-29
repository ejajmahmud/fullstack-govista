import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { Copy, Users, Receipt, Wallet } from "lucide-react";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { clientRegisterUrl } from "@/lib/referralLinks";
import toast from "react-hot-toast";

const idr = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "sales.read.own");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName } };
};

function SalesHome() {
  const [data, setData] = useState<{ referralCode: string; clientCount: number; salesCount: number; salesGross: number; salesNett: number } | null>(null);

  useEffect(() => {
    fetch("/api/sales/summary").then((r) => r.json()).then((j) => setData(j.ok ? j.data : null));
  }, []);

  const link = data ? clientRegisterUrl(data.referralCode) : "";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link disalin");
    } catch {
      toast.error("Gagal menyalin");
    }
  };

  if (!data) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-32 w-full rounded-2xl" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)}</div>
      </div>
    );
  }

  const tiles = [
    { label: "Klien", value: String(data.clientCount), icon: Users },
    { label: "Transaksi lunas", value: String(data.salesCount), icon: Receipt },
    { label: "Penjualan (nett)", value: idr(data.salesNett), icon: Wallet },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-navy-900">Ringkasan Sales</h1>
        <p className="text-xs text-slate-500">Bagikan link referral Anda dan pantau performa penjualan.</p>
      </div>

      <Card variant="glass" className="p-5">
        <p className="text-xs uppercase tracking-wide text-slate-400">Link referral Anda</p>
        <p className="mt-2 font-mono text-2xl font-bold tracking-wider text-navy-900">{data.referralCode}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <code className="clay-inset min-w-0 flex-1 truncate rounded-xl bg-white px-3 py-2 text-xs text-slate-600">{link}</code>
          <Button variant="clay" size="sm" onClick={copy}>
            <Copy className="mr-1.5 h-4 w-4" /> Salin link
          </Button>
        </div>
        <p className="mt-2 text-xs text-slate-500">Klien yang mendaftar lewat link ini otomatis terdaftar di bawah Anda.</p>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {tiles.map((t) => {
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

SalesHome.getLayout = withDashboardLayout("Ringkasan Sales");
export default SalesHome;
