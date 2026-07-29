import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Reveal } from "@/components/ui/Reveal";
import { Wallet, Users, Landmark, BarChart3, Receipt } from "lucide-react";

type Props = { email: string; name: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "reports.financial")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  return { props: { email: session.user.email ?? "", name: session.user.name ?? "" } };
};

export default function ReportsHubPage() {
  return (
    <>
      <div className="mx-auto max-w-4xl space-y-6">
        <Reveal>
          <p className="eyebrow">Admin · Laporan</p>
          <h2 className="mt-2 text-display-sm text-navy-900">Laporan</h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Pilih jenis laporan yang ingin Anda lihat atau ekspor.
          </p>
        </Reveal>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Reveal inView index={0}>
            <Link href="/admin/reports/financial" className="group block">
              <Card variant="glass" interactive className="h-full p-6 ring-1 ring-emerald-200/60">
                <span className="clay-navy flex h-11 w-11 items-center justify-center rounded-2xl text-white">
                  <Landmark className="h-6 w-6" />
                </span>
                <h3 className="mt-4 text-lg font-semibold text-navy-900 group-hover:text-emerald-800">
                  Laporan Keuangan
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  P&L konsolidasi: revenue (purchase + perf fee), pajak (PPN/PPh), komisi afiliasi, net.
                </p>
              </Card>
            </Link>
          </Reveal>

          <Reveal inView index={1}>
            <Link href="/admin/reports/money" className="group block">
              <Card variant="glass" interactive className="h-full p-6">
                <span className="clay-accent flex h-11 w-11 items-center justify-center rounded-2xl text-white">
                  <Wallet className="h-6 w-6" />
                </span>
                <h3 className="mt-4 text-lg font-semibold text-navy-900 group-hover:text-emerald-700">
                  Transaksi Pembelian
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Daftar transaksi pembelian paket per-baris (status, paid/pending/expired).
                </p>
              </Card>
            </Link>
          </Reveal>

          <Reveal inView index={2}>
            <Link href="/admin/reports/users" className="group block">
              <Card variant="glass" interactive className="h-full p-6">
                <span className="clay-navy flex h-11 w-11 items-center justify-center rounded-2xl text-white">
                  <Users className="h-6 w-6" />
                </span>
                <h3 className="mt-4 text-lg font-semibold text-navy-900 group-hover:text-accent2-700">
                  Laporan Pengguna
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Daftar pengguna baru dengan filter status dan profil risiko.
                </p>
              </Card>
            </Link>
          </Reveal>

          <Reveal inView index={3}>
            <Link href="/admin/reports/sales" className="group block">
              <Card variant="glass" interactive className="h-full p-6">
                <span className="clay-navy flex h-11 w-11 items-center justify-center rounded-2xl text-white">
                  <BarChart3 className="h-6 w-6" />
                </span>
                <h3 className="mt-4 text-lg font-semibold text-navy-900 group-hover:text-accent2-700">
                  Penjualan Agent
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Rekap transaksi lunas per agent — dasar insentif penjualan (dihitung manual).
                </p>
              </Card>
            </Link>
          </Reveal>

          <Reveal inView index={4}>
            <Link href="/admin/reports/transactions" className="group block">
              <Card variant="glass" interactive className="h-full p-6">
                <span className="clay-accent flex h-11 w-11 items-center justify-center rounded-2xl text-white">
                  <Receipt className="h-6 w-6" />
                </span>
                <h3 className="mt-4 text-lg font-semibold text-navy-900 group-hover:text-emerald-700">
                  Rincian Transaksi
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Semua transaksi lunas dengan rincian harga, PPN, dan potongan. Klik baris untuk detail.
                </p>
              </Card>
            </Link>
          </Reveal>
        </div>
      </div>
    </>
  );
}

ReportsHubPage.getLayout = withDashboardLayout("Laporan");
