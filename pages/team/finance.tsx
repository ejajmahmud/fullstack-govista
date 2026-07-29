import type { GetServerSideProps } from "next";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { TransactionsReport } from "@/components/reports/TransactionsReport";

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "team.read");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName } };
};

function TeamFinance() {
  return (
    <TransactionsReport
      title="Laporan Keuangan Tim"
      subtitle="Semua transaksi lunas dari agent & klien di bawah koordinasi Anda. Klik baris untuk rincian harga, PPN, dan potongan."
    />
  );
}

TeamFinance.getLayout = withDashboardLayout("Laporan Keuangan Tim");
export default TeamFinance;
