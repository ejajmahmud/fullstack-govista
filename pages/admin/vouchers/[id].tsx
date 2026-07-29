import { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { Db } from "@/lib/db/client";
import { VoucherService } from "@/lib/services/VoucherService";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { VoucherForm, toLocalInputValue, type VoucherFormValue } from "@/components/admin/VoucherForm";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Archive } from "lucide-react";
import { useConfirm } from "@/components/ui/confirm-dialog";

type Props = {
  email: string;
  name: string;
  voucher: VoucherFormValue & { usageCount: number };
  justSaved: boolean;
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
  const v = await VoucherService.getById(id);
  if (!v) return { notFound: true };

  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
      voucher: {
        id: v.id,
        code: v.code,
        discountPct: v.discountPct,
        appliesToAllPackages: v.appliesToAllPackages,
        packageIds: v.packageIds,
        validFromLocal: toLocalInputValue(new Date(v.validFrom)),
        validUntilLocal: toLocalInputValue(new Date(v.validUntil)),
        isActive: v.isActive,
        usageCount: v.usageCount,
      },
      justSaved: typeof ctx.query.saved === "string",
    },
  };
};

export default function EditVoucherPage(props: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const [archiving, setArchiving] = useState(false);

  const onArchive = async () => {
    const ok = await confirm({
      title: `Nonaktifkan voucher "${props.voucher.code}"?`,
      description: "Voucher tidak bisa di-redeem. Bisa diaktifkan kembali kapan saja via edit.",
      confirmLabel: "Nonaktifkan",
      danger: true,
    });
    if (!ok) return;
    setArchiving(true);
    try {
      const res = await fetch(`/api/admin/vouchers/${props.voucher.id}`, { method: "DELETE" });
      const json = await res.json();
      if (json.ok) router.replace("/admin/vouchers");
    } finally {
      setArchiving(false);
    }
  };

  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href="/admin/vouchers"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke daftar
        </Link>

        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-mono text-2xl font-bold tracking-tight text-slate-900">
              {props.voucher.code}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {props.voucher.usageCount}x dipakai
            </p>
          </div>
          {props.voucher.isActive && (
            <Button variant="outline" size="sm" className="rounded-xl" onClick={onArchive} disabled={archiving}>
              <Archive className="mr-1 h-4 w-4" />
              {archiving ? "Memproses…" : "Nonaktifkan"}
            </Button>
          )}
        </div>

        {props.justSaved && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            Perubahan tersimpan.
          </div>
        )}

        <VoucherForm initial={props.voucher} />
      </div>
    </>
  );
}

EditVoucherPage.getLayout = withDashboardLayout("Detail voucher");
