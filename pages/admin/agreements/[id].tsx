import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { Db } from "@/lib/db/client";
import { Agreement } from "@/lib/db/models";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { AgreementForm, type AgreementFormValue } from "@/components/admin/AgreementForm";
import { ArrowLeft, CheckCircle2 } from "lucide-react";

type Props = {
  email: string;
  name: string;
  agreement: AgreementFormValue;
  isActive: boolean;
};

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
  const a = await Agreement.findById(id).lean();
  if (!a) return { notFound: true };

  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
      isActive: a.isActive,
      agreement: {
        id: String(a._id),
        version: a.version,
        title: a.title,
        body: a.body,
        purpose: "registration",
        kind: (a.kind ?? "legacy") as "tos" | "privacy" | "legacy",
        isActive: a.isActive,
      },
    },
  };
};

export default function AgreementDetailPage(props: Props) {
  return (
    <>
      <div className="mx-auto max-w-4xl space-y-6">
        <Link
          href="/admin/agreements"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali
        </Link>

        <div className="flex items-center gap-3">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {props.agreement.version}
          </h2>
          {props.isActive && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-3 w-3" /> Aktif
            </span>
          )}
        </div>

        <AgreementForm initial={props.agreement} readOnly={props.isActive} />
      </div>
    </>
  );
}

AgreementDetailPage.getLayout = withDashboardLayout("Detail Perjanjian");
