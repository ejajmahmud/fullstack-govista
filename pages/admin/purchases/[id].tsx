import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirm } from "@/components/ui/confirm-dialog";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  FileText,
  ExternalLink,
  ImageOff,
} from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";
import type { PurchaseStatus, PaymentMethod } from "@/lib/db/types";

type Detail = {
  id: string;
  purchaseNo: string;
  packageSnapshot: { name: string; type: string; price: number; durationDays: number };
  amount: number;
  status: PurchaseStatus;
  paymentMethod: PaymentMethod;
  flip: {
    mode?: string;
    billId?: string;
    paymentUrl?: string;
    bankCode?: string;
    paymentMethod?: string;
  } | null;
  manualTransfer: {
    proofKey: string | null;
    proofMime: string | null;
    proofUploadedAt: string | null;
    reviewedAt: string | null;
    rejectionReason: string | null;
  } | null;
  agreementSignedAt: string | null;
  paidAt: string | null;
  createdAt: string;
  expiresAt: string;
  user: {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    status: string;
  } | null;
  subscription: { status: string; endDate: string } | null;
};

type Props = { email: string; name: string; purchaseId: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "purchases.review")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  const id = ctx.params?.id;
  if (typeof id !== "string") return { notFound: true };
  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
      purchaseId: id,
    },
  };
};

const STATUS_LABEL: Record<PurchaseStatus, { label: string; cn: string }> = {
  awaiting_signature: { label: "Menunggu TTD", cn: "bg-violet-50 text-violet-700 ring-violet-200" },
  pending: { label: "Menunggu pembayaran", cn: "bg-amber-50 text-amber-700 ring-amber-200" },
  awaiting_review: { label: "Menunggu review", cn: "bg-ocean-50 text-ocean-700 ring-ocean-200" },
  paid: { label: "Lunas", cn: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  failed: { label: "Gagal", cn: "bg-red-50 text-red-700 ring-red-200" },
  expired: { label: "Kadaluarsa", cn: "bg-slate-50 text-slate-500 ring-slate-200" },
  refunded: { label: "Dikembalikan", cn: "bg-blue-50 text-blue-700 ring-blue-200" },
};

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminPurchaseDetailPage(props: Props) {
  const confirm = useConfirm();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setDetail(null);
    const res = await fetch(`/api/admin/purchases/${props.purchaseId}`);
    const j = await res.json();
    setDetail(j.ok ? j.data : null);
  }, [props.purchaseId]);

  useEffect(() => {
    void load();
  }, [load]);

  const approve = async () => {
    const ok = await confirm({
      title: "Approve pembayaran ini?",
      description:
        "Subscription akan langsung aktif dan notifikasi (email + WA + in-app) terkirim ke user.",
      confirmLabel: "Approve",
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/purchases/${props.purchaseId}/approve`, {
        method: "POST",
      });
      const j = await res.json();
      if (!j.ok) {
        setError(j.error?.message ?? "Gagal approve");
        return;
      }
      await load();
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    if (reason.trim().length < 5) {
      setError("Alasan minimal 5 karakter");
      return;
    }
    const ok = await confirm({
      title: "Tolak bukti pembayaran ini?",
      description: "User akan dinotifikasi via email + WA dengan alasan yang Anda berikan.",
      confirmLabel: "Tolak",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/purchases/${props.purchaseId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      const j = await res.json();
      if (!j.ok) {
        setError(j.error?.message ?? "Gagal reject");
        return;
      }
      setRejecting(false);
      setReason("");
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (!detail) {
    return (
      <>
        <div className="mx-auto max-w-3xl space-y-4">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      </>
    );
  }

  const cfg = STATUS_LABEL[detail.status];
  const proofUrl =
    detail.manualTransfer?.proofKey && `/api/files/${detail.manualTransfer.proofKey}`;
  const isImage =
    detail.manualTransfer?.proofMime?.startsWith("image/") ?? false;
  const isPdf = detail.manualTransfer?.proofMime === "application/pdf";
  const canReview = detail.status === "awaiting_review" && detail.paymentMethod === "manual_transfer";

  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href="/admin/purchases"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke daftar
        </Link>

        <div className="clay-sm bg-white p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500">Pembelian</p>
              <h2 className="mt-1 text-xl font-semibold text-slate-900">
                {detail.packageSnapshot.name}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {detail.purchaseNo} · dibuat {formatDate(detail.createdAt)}
              </p>
            </div>
            <span
              className={cn(
                "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                cfg.cn
              )}
            >
              {cfg.label}
            </span>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Nominal</dt>
              <dd className="font-semibold tabular-nums">{formatIDR(detail.amount)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Metode</dt>
              <dd className="font-medium">
                {detail.paymentMethod === "manual_transfer" ? "Manual transfer" : "Flip"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Durasi</dt>
              <dd>{detail.packageSnapshot.durationDays} hari</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Tipe paket</dt>
              <dd className="capitalize">{detail.packageSnapshot.type}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">TTD agreement</dt>
              <dd>{formatDate(detail.agreementSignedAt)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Dibayar</dt>
              <dd>{formatDate(detail.paidAt)}</dd>
            </div>
          </dl>

          {detail.subscription && (
            <p className="mt-4 rounded-2xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              Subscription <strong>{detail.subscription.status}</strong> sampai{" "}
              {formatDate(detail.subscription.endDate)}.
            </p>
          )}
        </div>

        {detail.user && (
          <div className="clay-sm bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">Pelanggan</h3>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Nama</dt>
                <dd>{detail.user.fullName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Status akun</dt>
                <dd className="capitalize">{detail.user.status.replace(/_/g, " ")}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Email</dt>
                <dd>{detail.user.email}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Telepon</dt>
                <dd>{detail.user.phone}</dd>
              </div>
            </dl>
            <Link
              href={`/admin/users/${detail.user.id}`}
              className="mt-3 inline-block text-xs font-medium text-ocean-600 hover:underline"
            >
              Buka profil user →
            </Link>
          </div>
        )}

        {detail.paymentMethod === "manual_transfer" && (
          <div className="clay-sm bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">Bukti transfer</h3>
            {detail.manualTransfer?.proofKey ? (
              <>
                <p className="mt-1 text-xs text-slate-500">
                  Diupload {formatDate(detail.manualTransfer.proofUploadedAt)}
                </p>
                <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                  {isImage && proofUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={proofUrl} alt="Bukti transfer" className="w-full" />
                  ) : isPdf && proofUrl ? (
                    <a
                      href={proofUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 p-4 text-sm font-medium text-ocean-700 hover:underline"
                    >
                      <FileText className="h-4 w-4" /> Buka PDF bukti
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <div className="flex items-center justify-center p-8 text-slate-400">
                      <ImageOff className="h-8 w-8" />
                    </div>
                  )}
                </div>
              </>
            ) : (
              <p className="mt-2 rounded-md border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                User belum upload bukti pembayaran.
              </p>
            )}

            {detail.manualTransfer?.rejectionReason && (
              <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
                <p className="font-semibold">Alasan penolakan</p>
                <p className="mt-1">{detail.manualTransfer.rejectionReason}</p>
              </div>
            )}

            {canReview && (
              <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                <h4 className="text-sm font-semibold text-slate-900">Tindakan review</h4>
                {error && (
                  <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {error}
                  </p>
                )}
                {rejecting ? (
                  <div className="space-y-2">
                    <Textarea
                      rows={3}
                      placeholder="Alasan penolakan (min 5 karakter, akan dikirim ke user via email + WA)"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        className="rounded-xl"
                        onClick={() => {
                          setRejecting(false);
                          setReason("");
                          setError(null);
                        }}
                        disabled={busy}
                      >
                        Batal
                      </Button>
                      <Button
                        variant="destructive"
                        onClick={reject}
                        disabled={busy || reason.trim().length < 5}
                      >
                        {busy ? "Memproses…" : "Tolak bukti pembayaran"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Button variant="clay" onClick={approve} disabled={busy}>
                      <CheckCircle2 className="mr-1 h-4 w-4" />{" "}
                      {busy ? "Memproses…" : "Approve & aktifkan langganan"}
                    </Button>
                    <Button
                      variant="outline"
                      className="rounded-xl"
                      onClick={() => setRejecting(true)}
                      disabled={busy}
                    >
                      <XCircle className="mr-1 h-4 w-4" /> Tolak
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

AdminPurchaseDetailPage.getLayout = withDashboardLayout("Detail pembelian");
