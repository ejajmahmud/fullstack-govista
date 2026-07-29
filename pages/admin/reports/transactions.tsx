import type { GetServerSideProps } from "next";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { TransactionsReport } from "@/components/reports/TransactionsReport";

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const result = await PageGuards.requirePermission(ctx, "reports.financial");
  if (!result.allowed) return { redirect: result.redirect };
  return { props: { email: result.viewer.email, name: result.viewer.fullName } };
};

function AdminTransactions() {
  return (
    <TransactionsReport
      title="Rincian Transaksi (semua)"
      subtitle="Semua transaksi lunas di seluruh sistem. Klik baris untuk rincian harga, PPN, dan potongan."
    />
  );
}

AdminTransactions.getLayout = withDashboardLayout("Rincian Transaksi");
export default AdminTransactions;
