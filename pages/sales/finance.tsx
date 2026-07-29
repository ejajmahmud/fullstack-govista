import type { GetServerSideProps } from "next";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { TransactionsReport } from "@/components/reports/TransactionsReport";

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "sales.read.own");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName } };
};

function SalesFinance() {
  return (
    <TransactionsReport
      title="Laporan Keuangan"
      subtitle="Semua transaksi lunas dari klien Anda. Klik baris untuk rincian harga, PPN, dan potongan."
    />
  );
}

SalesFinance.getLayout = withDashboardLayout("Laporan Keuangan");
export default SalesFinance;
