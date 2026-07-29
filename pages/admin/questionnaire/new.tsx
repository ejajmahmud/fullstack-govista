import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { QuestionForm } from "@/components/admin/QuestionForm";
import { ArrowLeft } from "lucide-react";

type Props = { email: string; name: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "system.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  return { props: { email: session.user.email ?? "", name: session.user.name ?? "" } };
};

export default function NewQuestionPage() {
  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href="/admin/questionnaire"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali
        </Link>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Pertanyaan baru</h2>
        <QuestionForm />
      </div>
    </>
  );
}

NewQuestionPage.getLayout = withDashboardLayout("Pertanyaan baru");
