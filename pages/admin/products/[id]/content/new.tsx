import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { Db } from "@/lib/db/client";
import { ServicePackage } from "@/lib/db/models";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { ContentForm } from "@/components/admin/ContentForm";
import { ArrowLeft } from "lucide-react";

type Props = { email: string; name: string; packageId: string; packageName: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "packages.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  const id = ctx.params?.id;
  if (typeof id !== "string") return { notFound: true };
  await Db.connect();
  const pkg = await ServicePackage.findById(id).select("name").lean();
  if (!pkg) return { notFound: true };
  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
      packageId: id,
      packageName: pkg.name,
    },
  };
};

export default function NewContentPage(props: Props) {
  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href={`/admin/products/${props.packageId}/content`}
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali
        </Link>

        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Konten baru</h2>
        <p className="text-sm text-slate-500">{props.packageName}</p>

        <ContentForm mode="create" packageId={props.packageId} />
      </div>
    </>
  );
}

NewContentPage.getLayout = withDashboardLayout("Konten Baru");
