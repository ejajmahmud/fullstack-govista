import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal } from "@/components/ui/Reveal";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileSignature,
  Receipt,
  ShieldCheck,
  Ticket,
  Wallet,
  XCircle,
} from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";
import type { PurchaseStatus, PaymentMethod, UserRole } from "@/lib/db/types";

type Detail = {
  id: string;
  purchaseNo: string;
  packageId: string;
  packageName: string;
  packageType: string;
  packageDurationDays: number;
  amount: number;
  originalAmount: number | null;
  voucherCode: string | null;
  discountPct: number | null;
  discountAmount: number | null;
  status: PurchaseStatus;
  paymentMethod: PaymentMethod;
  signingUrl: string | null;
  agreementSignedAt: string | null;
  agreementVersion: string | null;
  paidAt: string | null;
  expiresAt: string;
  createdAt: string;
  manualTransfer: {
    hasProof: boolean;
    proofKey: string | null;
    proofUploadedAt: string | null;
    reviewedAt: string | null;
    rejectionReason: string | null;
  } | null;
  flip: { hasBill: boolean; paymentUrl: string | null };
};

type Props = { email: string; name: string; role: UserRole; purchaseId: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await requireLiveStatus(ctx, "dashboard.read");
  if ("redirect" in result) return result;
  if (result.user.role === "super_admin") {
    return { redirect: { destination: "/admin", permanent: false } };
  }
  const id = ctx.params?.id;
  if (typeof id !== "string") return { notFound: true };
  return {
    props: {
      email: result.user.email,
      name: result.user.name,
      role: result.user.role,
      purchaseId: id,
    },
  };
};

const STATUS_CFG: Record<PurchaseStatus, { label: string; tone: string; icon: React.ReactNode }> = {
  awaiting_signature: {
    label: "Menunggu tanda tangan",
    tone: "bg-violet-50 text-violet-700 ring-violet-200",
    icon: <FileSignature className="h-4 w-4" />,
  },
  pending: {
    label: "Menunggu pembayaran",
    tone: "bg-amber-50 text-amber-700 ring-amber-200",
    icon: <Wallet className="h-4 w-4" />,
  },
  awaiting_review: {
    label: "Menunggu verifikasi admin",
    tone: "bg-ocean-50 text-ocean-700 ring-ocean-200",
    icon: <Clock className="h-4 w-4" />,
  },
  paid: {
    label: "Lunas",
    tone: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    icon: <CheckCircle2 className="h-4 w-4" />,
  },
  failed: {
    label: "Gagal",
    tone: "bg-red-50 text-red-700 ring-red-200",
    icon: <XCircle className="h-4 w-4" />,
  },
  expired: {
    label: "Kadaluarsa",
    tone: "bg-slate-100 text-slate-500 ring-slate-200",
    icon: <Clock className="h-4 w-4" />,
  },
  refunded: {
    label: "Dikembalikan",
    tone: "bg-blue-50 text-blue-700 ring-blue-200",
    icon: <Receipt className="h-4 w-4" />,
  },
};

const METHOD_LABEL: Record<PaymentMethod, string> = {
  flip: "Flip (VA / QRIS)",
  manual_transfer: "Transfer manual",
};

function fmtDateTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function PurchaseDetailPage(props: Props) {
  const router = useRouter();
  const [data, setData] = useState<Detail | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let aborted = false;
    fetch(`/api/purchases/${props.purchaseId}`)
      .then((r) => r.json())
      .then((j) => {
        if (aborted) return;
        if (!j.ok) setNotFound(true);
        else setData(j.data);
      });
    return () => {
      aborted = true;
    };
  }, [props.purchaseId]);

  if (notFound) {
    return (
      <>
        <div className="mx-auto max-w-3xl py-12 text-center">
          <Receipt className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm text-slate-500">Pembelian tidak ditemukan.</p>
          <Link
            href="/dashboard/purchases"
            className="mt-2 inline-block text-sm font-medium text-accent2-600 hover:underline"
          >
            Kembali ke riwayat →
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href="/dashboard/purchases"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke riwayat
        </Link>

        {data === null ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <DetailContent data={data} onRefresh={() => router.replace(router.asPath)} />
        )}
      </div>
    </>
  );
}

PurchaseDetailPage.getLayout = withDashboardLayout("Detail Pembelian");

function DetailContent({ data, onRefresh: _onRefresh }: { data: Detail; onRefresh: () => void }) {
  const cfg = STATUS_CFG[data.status];
  const showActionable =
    data.status === "awaiting_signature" ||
    data.status === "pending" ||
    data.status === "awaiting_review";

  return (
    <>
      {/* Header card */}
      <Reveal>
      <Card variant="glass" className="overflow-hidden p-0">
        <div className="border-b border-zinc-100 px-6 py-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="eyebrow text-slate-400">
                {data.purchaseNo}
              </p>
              <h2 className="mt-1 text-display-sm text-navy-900">
                {data.packageName}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Akses {data.packageDurationDays} hari
              </p>
            </div>
            <span
              className={cn(
                "shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset",
                cfg.tone
              )}
            >
              {cfg.icon}
              {cfg.label}
            </span>
          </div>
        </div>

        {/* Amount section */}
        <div className="px-6 py-5">
          {data.voucherCode && data.originalAmount && data.discountAmount ? (
            <>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-mono text-sm text-slate-400 line-through tabular-nums">
                  {formatIDR(data.originalAmount)}
                </span>
                <span className="font-mono text-3xl font-bold text-emerald-600 tabular-nums">
                  {formatIDR(data.amount)}
                </span>
              </div>
              <div className="mt-3 inline-flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800">
                <Ticket className="h-3.5 w-3.5" />
                Voucher <span className="font-mono font-semibold">{data.voucherCode}</span>{" "}
                · {data.discountPct}% (−{formatIDR(data.discountAmount)})
              </div>
            </>
          ) : (
            <span className="font-mono text-3xl font-bold text-navy-900 tabular-nums">
              {formatIDR(data.amount)}
            </span>
          )}
        </div>

        {/* CTAs */}
        {showActionable && (
          <div className="border-t border-zinc-100 bg-zinc-50/60 px-6 py-4">
            <Link href={`/dashboard/purchases/${data.id}/pay`}>
              <Button variant="clay" className="w-full sm:w-auto">
                {data.status === "awaiting_signature"
                  ? "Lanjutkan tanda tangan"
                  : data.status === "pending"
                    ? "Lanjutkan pembayaran"
                    : "Lihat status verifikasi"}
                <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            </Link>
          </div>
        )}

        {data.status === "paid" && (
          <div className="border-t border-slate-100 bg-emerald-50/30 px-6 py-4">
            <Link href={`/dashboard/packages/${data.packageId}`}>
              <Button variant="outline" className="w-full rounded-xl sm:w-auto">
                Buka konten paket
                <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            </Link>
          </div>
        )}

        {(data.status === "failed" || data.status === "expired") && (
          <div className="border-t border-slate-100 bg-slate-50/60 px-6 py-4">
            <Link href={`/dashboard/products/${data.packageId}`}>
              <Button variant="outline" className="w-full rounded-xl sm:w-auto">
                Beli ulang paket
                <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            </Link>
          </div>
        )}
      </Card>
      </Reveal>

      {/* Timeline */}
      <Reveal index={1} inView>
      <Card className="p-0">
        <div className="border-b border-zinc-100 px-6 py-4">
          <h3 className="eyebrow text-accent2-600">Timeline</h3>
        </div>
        <ul className="divide-y divide-zinc-100 px-6 py-2">
          <TimelineRow
            label="Dibuat"
            value={fmtDateTime(data.createdAt)}
            icon={<Receipt className="h-4 w-4" />}
            done
          />
          <TimelineRow
            label="Tanda tangan e-perjanjian"
            value={
              data.agreementSignedAt
                ? `Ditandatangani ${fmtDateTime(data.agreementSignedAt)}${data.agreementVersion ? ` · v${data.agreementVersion}` : ""}`
                : "Menunggu tanda tangan"
            }
            icon={<FileSignature className="h-4 w-4" />}
            done={!!data.agreementSignedAt}
          />
          <TimelineRow
            label="Pembayaran"
            value={
              data.status === "paid"
                ? `Lunas ${fmtDateTime(data.paidAt)} · ${METHOD_LABEL[data.paymentMethod]}`
                : data.paymentMethod === "manual_transfer" && data.manualTransfer?.hasProof
                  ? `Bukti diunggah ${fmtDateTime(data.manualTransfer.proofUploadedAt)} — menunggu verifikasi admin`
                  : data.paymentMethod === "flip" && data.flip.hasBill
                    ? "Bill aktif — silakan bayar via VA/QRIS"
                    : `Metode: ${METHOD_LABEL[data.paymentMethod]}`
            }
            icon={<Wallet className="h-4 w-4" />}
            done={data.status === "paid"}
            error={data.status === "failed" || data.status === "expired"}
          />
          {data.status === "paid" && (
            <TimelineRow
              label="Langganan aktif"
              value={`Akses ${data.packageDurationDays} hari`}
              icon={<ShieldCheck className="h-4 w-4" />}
              done
            />
          )}
        </ul>
      </Card>
      </Reveal>

      {/* Rejection reason / proof preview */}
      {data.manualTransfer?.rejectionReason && (
        <section className="rounded-2xl border border-rose-200 bg-rose-50/30 p-5 shadow-e1">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-rose-900">
            <XCircle className="h-4 w-4" />
            Bukti pembayaran ditolak
          </h3>
          <p className="mt-2 text-sm text-rose-800">{data.manualTransfer.rejectionReason}</p>
          {data.manualTransfer.reviewedAt && (
            <p className="mt-1 text-xs text-rose-700">
              Diverifikasi {fmtDateTime(data.manualTransfer.reviewedAt)}
            </p>
          )}
        </section>
      )}

      {data.manualTransfer?.hasProof && data.manualTransfer.proofKey && (
        <Card variant="glass" className="p-5">
          <h3 className="text-sm font-semibold text-navy-900">Bukti transfer Anda</h3>
          <p className="mt-1 text-xs text-slate-500">
            Diunggah {fmtDateTime(data.manualTransfer.proofUploadedAt)}.
          </p>
          <a
            href={`/api/files/${data.manualTransfer.proofKey}`}
            target="_blank"
            rel="noopener"
            className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-accent2-700 hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Buka file
          </a>
        </Card>
      )}

      {/* Footer info */}
      <p className="text-center text-xs text-slate-400">
        Pembelian berlaku sampai {fmtDateTime(data.expiresAt)} kalau belum dibayar.
      </p>
    </>
  );
}

function TimelineRow({
  label,
  value,
  icon,
  done,
  error,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  done?: boolean;
  error?: boolean;
}) {
  return (
    <li className="flex items-start gap-3 py-3">
      <div
        className={cn(
          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-1 ring-inset",
          error
            ? "bg-rose-50 text-rose-700 ring-rose-200"
            : done
              ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
              : "bg-slate-50 text-slate-400 ring-slate-200"
        )}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-slate-900">{label}</p>
        <p className="mt-0.5 text-xs text-slate-500">{value}</p>
      </div>
    </li>
  );
}
