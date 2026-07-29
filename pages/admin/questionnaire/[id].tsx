import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { Db } from "@/lib/db/client";
import { QuestionnaireQuestion } from "@/lib/db/models";
import type { QuestionCategory, InputType } from "@/lib/db/types";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { QuestionForm, type QuestionFormValue } from "@/components/admin/QuestionForm";
import { ArrowLeft } from "lucide-react";

type Props = { email: string; name: string; question: QuestionFormValue };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "system.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  const id = ctx.params?.id;
  if (typeof id !== "string") return { notFound: true };

  await Db.connect();
  const q = await QuestionnaireQuestion.findById(id).lean();
  if (!q) return { notFound: true };

  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
      question: {
        id: String(q._id),
        category: q.category as QuestionCategory,
        questionText: q.questionText,
        inputType: q.inputType as InputType,
        options: (q.options ?? []).map((o) => ({ label: o.label, value: o.value, score: o.score })),
        required: q.required,
        isActive: q.isActive,
      },
    },
  };
};

export default function EditQuestionPage(props: Props) {
  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href="/admin/questionnaire"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali
        </Link>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Edit pertanyaan</h2>
        <QuestionForm initial={props.question} />
      </div>
    </>
  );
}

EditQuestionPage.getLayout = withDashboardLayout("Edit pertanyaan");
