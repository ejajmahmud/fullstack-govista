import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import type { GetServerSideProps } from "next";
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { Db } from "@/lib/db/client";
import { Purchase } from "@/lib/db/models";
import { SystemConfigService } from "@/lib/services/SystemConfigService";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { FileDropzone } from "@/components/onboarding/FileDropzone";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal } from "@/components/ui/Reveal";
import {
  ArrowLeft,
  Copy,
  CheckCircle2,
  Banknote,
  Clock,
  AlertTriangle,
  FileSignature,
  Wallet,
  Building2,
} from "lucide-react";
import { formatIDR, cn } from "@/lib/utils";
import type { PurchaseStatus, PaymentMethod, UserRole } from "@/lib/db/types";

type BankConfig = {
  bank: string;
  accountNumber: string;
  accountName: string;
  instructions?: string;
};

type Detail = {
  id: string;
  purchaseNo: string;
  packageName: string;
  amount: number;
  status: PurchaseStatus;
  paymentMethod: PaymentMethod;
  agreementSignedAt: string | null;
  paidAt: string | null;
  manualTransfer: {
    hasProof: boolean;
    proofUploadedAt: string | null;
    rejectionReason: string | null;
  } | null;
  flip: {
    hasBill: boolean;
    paymentUrl: string | null;
  };
  methodMutable: boolean;
  canSign: boolean;
  canGenerateBill: boolean;
  canSubmitProof: boolean;
};

type Props = {
  email: string;
  name: string;
  role: UserRole;
  purchaseId: string;
  bank: BankConfig;
};

const FALLBACK_BANK: BankConfig = {
  bank: "BCA",
  accountNumber: "4978330353",
  accountName: "Vistamaju Penasihat Berjangka",
  instructions:
    "Transfer sesuai nominal tercantum. Setelah transfer, upload bukti pembayaran untuk diverifikasi admin (1×24 jam kerja).",
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await requireLiveStatus(ctx, "dashboard.read");
  if ("redirect" in result) return result;
  if (result.user.role === "super_admin") {
    return { redirect: { destination: "/admin", permanent: false } };
  }

  const id = ctx.params?.id;
  if (typeof id !== "string") return { notFound: true };

  await Db.connect();
  const p = await Purchase.findById(id).select("_id userId").lean();
  if (!p) return { notFound: true };
  if (String(p.userId) !== result.user.id) return { notFound: true };

  const cfg =
    (await SystemConfigService.get<BankConfig>("payment.manual_transfer")) ?? FALLBACK_BANK;

  return {
    props: {
      email: result.user.email,
      name: result.user.name,
      role: result.user.role,
      purchaseId: id,
      bank: cfg,
    },
  };
};

export default function PayPage(props: Props) {
  const router = useRouter();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const r = await fetch(`/api/purchases/${props.purchaseId}`);
    const j = await r.json();
    if (!j.ok) {
      setError(j.error?.message ?? "Tidak dapat memuat detail pembelian");
      return;
    }
    setDetail(j.data);
  }, [props.purchaseId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <div className="mx-auto max-w-2xl space-y-6">
        <Link
          href="/dashboard/purchases"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke pembelian
        </Link>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 shadow-e1">
            {error}
          </div>
        )}

        {!detail ? (
          <div className="space-y-4">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
        ) : (
          <PayContent
            detail={detail}
            bank={props.bank}
            onChanged={load}
            onPaid={() => router.replace("/dashboard/subscriptions")}
          />
        )}
      </div>
    </>
  );
}

PayPage.getLayout = withDashboardLayout("Pembayaran");

function PayContent({
  detail,
  bank,
  onChanged,
}: {
  detail: Detail;
  bank: BankConfig;
  onChanged: () => Promise<void> | void;
  onPaid: () => void;
}) {
  const isPaid = detail.status === "paid";
  const isAwaitingReview = detail.status === "awaiting_review";
  const isFailed = detail.status === "failed";

  return (
    <>
      <PurchaseSummaryCard detail={detail} />

      {isPaid ? (
        <PaidCard />
      ) : (
        <>
          <SignatureCard detail={detail} />
          <MethodPicker detail={detail} onChanged={onChanged} />

          {detail.paymentMethod === "flip" ? (
            <FlipMaintenanceCard detail={detail} onChanged={onChanged} />
          ) : (
            <ManualActionCard
              detail={detail}
              bank={bank}
              isAwaitingReview={isAwaitingReview}
              isFailed={isFailed}
              onChanged={onChanged}
            />
          )}
        </>
      )}
    </>
  );
}

function PurchaseSummaryCard({ detail }: { detail: Detail }) {
  return (
    <Reveal>
      <Card variant="glass" className="p-5">
        <p className="eyebrow text-accent2-600">Pembelian</p>
        <h2 className="mt-1 text-xl font-semibold text-navy-900">{detail.packageName}</h2>
        <div className="clay-navy mt-3 flex items-end justify-between gap-3 rounded-2xl px-4 py-3">
          <p className="font-mono text-sm text-white/70">{detail.purchaseNo}</p>
          <p className="font-mono text-2xl font-bold tabular-nums text-white">
            {formatIDR(detail.amount)}
          </p>
        </div>
      </Card>
    </Reveal>
  );
}

function PaidCard() {
  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
      <p className="flex items-center gap-2 text-base font-semibold">
        <CheckCircle2 className="h-5 w-5" /> Pembayaran sudah dikonfirmasi
      </p>
      <p className="mt-2">
        Langganan Anda sudah aktif.{" "}
        <Link href="/dashboard/subscriptions" className="font-medium underline">
          Buka langganan saya
        </Link>
      </p>
    </div>
  );
}

function SignatureCard({ detail }: { detail: Detail }) {
  const [signing, setSigning] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const signed = !!detail.agreementSignedAt;

  const startSigning = async () => {
    setErr(null);
    setSigning(true);
    try {
      const r = await fetch(`/api/purchases/${detail.id}/sign`, { method: "POST" });
      const j = await r.json();
      if (!j.ok) {
        setErr(j.error?.message ?? "Gagal memulai tanda tangan");
        return;
      }
      window.location.href = j.data.signingUrl;
    } finally {
      setSigning(false);
    }
  };

  return (
    <section
      className={cn(
        "rounded-2xl border p-5 shadow-sm",
        signed
          ? "border-emerald-200 bg-emerald-50/40"
          : "border-amber-200 bg-amber-50/40"
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl",
            signed ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
          )}
        >
          {signed ? <CheckCircle2 className="h-5 w-5" /> : <FileSignature className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-slate-900">
            {signed ? "Perjanjian sudah ditandatangani" : "Tanda tangani perjanjian dulu"}
          </h3>
          {signed ? (
            <p className="mt-1 text-sm text-slate-600">
              Diteken{" "}
              {new Date(detail.agreementSignedAt!).toLocaleString("id-ID", {
                day: "2-digit",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
              . Lanjutkan ke pembayaran di bawah.
            </p>
          ) : (
            <>
              <p className="mt-1 text-sm text-slate-700">
                Sebelum membayar, Anda perlu menandatangani perjanjian layanan secara elektronik.
                Dokumen ini memuat <strong>hak &amp; kewajiban</strong> Anda sebagai klien, klausul
                risiko produk CFD/futures, serta kebijakan privasi data.
              </p>
              <p className="mt-2 text-xs text-slate-500">
                Tanda tangan elektronik bersifat mengikat. Pastikan Anda sudah membaca dokumen
                sebelum menandatangani.
              </p>
            </>
          )}
          {err && (
            <p className="mt-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {err}
            </p>
          )}
          {!signed && (
            <div className="mt-4">
              <Button variant="clay" onClick={startSigning} disabled={signing}>
                <FileSignature className="mr-1 h-4 w-4" />
                {signing ? "Memuat dokumen…" : "Tanda tangani sekarang"}
              </Button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function MethodPicker({
  detail,
  onChanged,
}: {
  detail: Detail;
  onChanged: () => Promise<void> | void;
}) {
  const [updating, setUpdating] = useState<PaymentMethod | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const choose = async (method: PaymentMethod) => {
    if (method === detail.paymentMethod) return;
    if (!detail.methodMutable) {
      setErr("Metode sudah dikunci karena bukti/billing telah dibuat.");
      return;
    }
    setErr(null);
    setUpdating(method);
    try {
      const r = await fetch(`/api/purchases/${detail.id}/method`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method }),
      });
      const j = await r.json();
      if (!j.ok) {
        setErr(j.error?.message ?? "Gagal mengubah metode");
        return;
      }
      await onChanged();
    } finally {
      setUpdating(null);
    }
  };

  return (
    <Card variant="glass" className="p-5">
      <h3 className="text-base font-semibold text-navy-900">Pilih metode pembayaran</h3>
      <p className="mt-1 text-xs text-slate-500">
        Anda dapat mengubah metode selama belum ada tagihan/bukti yang dibuat.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <MethodOption
          method="flip"
          icon={<Wallet className="h-5 w-5" />}
          title="VA / QRIS (otomatis)"
          subtitle="Under maintenance — sedang dalam proses perizinan. Sementara pakai transfer manual."
          active={detail.paymentMethod === "flip"}
          // Hard-disabled: payment gateway VA/QRIS belum live (masih perizinan)
          disabled
          loading={false}
          onClick={() => undefined}
          maintenance
        />
        <MethodOption
          method="manual_transfer"
          icon={<Building2 className="h-5 w-5" />}
          title="Transfer manual"
          subtitle="Transfer ke rekening BCA Vistamaju + upload bukti. Verifikasi admin 1×24 jam."
          active={detail.paymentMethod === "manual_transfer"}
          disabled={!detail.methodMutable}
          loading={updating === "manual_transfer"}
          onClick={() => choose("manual_transfer")}
        />
      </div>

      {err && (
        <p className="mt-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {err}
        </p>
      )}
      {!detail.methodMutable && (
        <p className="mt-3 text-xs text-slate-500">
          Untuk mengganti metode setelah dikunci, ajukan pembatalan ke support dan buat
          pembelian baru.
        </p>
      )}
    </Card>
  );
}

function MethodOption({
  icon,
  title,
  subtitle,
  active,
  disabled,
  loading,
  onClick,
  maintenance,
}: {
  method: PaymentMethod;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  active: boolean;
  disabled: boolean;
  loading: boolean;
  onClick: () => void;
  maintenance?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className={cn(
        "relative rounded-2xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent2-400",
        active
          ? "border-accent2-500 bg-accent2-50 ring-1 ring-accent2-300 shadow-e1"
          : "border-zinc-200 bg-white hover:border-zinc-300 hover:shadow-e1",
        (disabled || loading) && "cursor-not-allowed opacity-60"
      )}
    >
      {maintenance && (
        <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-800">
          Under maintenance
        </span>
      )}
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-xl",
            active ? "bg-accent2-100 text-accent2-700" : "bg-zinc-100 text-slate-600"
          )}
        >
          {icon}
        </span>
        <p
          className={cn(
            "text-sm font-semibold",
            active ? "text-accent2-900" : "text-navy-900"
          )}
        >
          {title}
        </p>
        {active && <CheckCircle2 className="ml-auto h-4 w-4 text-accent2-600" />}
      </div>
      <p className="mt-2 text-xs text-slate-600">{subtitle}</p>
      {loading && <p className="mt-2 text-xs text-slate-500">Menyimpan…</p>}
    </button>
  );
}

function FlipMaintenanceCard({
  detail,
  onChanged,
}: {
  detail: Detail;
  onChanged: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const switchToManual = async () => {
    setErr(null);
    setBusy(true);
    try {
      const r = await fetch(`/api/purchases/${detail.id}/method`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method: "manual_transfer" }),
      });
      const j = await r.json();
      if (!j.ok) {
        setErr(j.error?.message ?? "Gagal mengganti metode");
        return;
      }
      await onChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
      <h3 className="flex items-center gap-2 text-base font-semibold text-amber-900">
        <AlertTriangle className="h-5 w-5" /> VA / QRIS sedang under maintenance
      </h3>
      <p className="mt-2 text-sm text-amber-800">
        Layanan pembayaran otomatis Virtual Account / QRIS sedang dalam proses perizinan.
        Pembelian Anda saat ini ter-set ke VA/QRIS. Silakan switch ke transfer manual untuk
        melanjutkan pembayaran.
      </p>
      {err && (
        <p className="mt-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {err}
        </p>
      )}
      <Button
        variant="clay"
        className="mt-4 w-full sm:w-auto"
        onClick={switchToManual}
        disabled={busy || !detail.methodMutable}
      >
        <Building2 className="mr-2 h-4 w-4" />
        {busy ? "Memproses…" : "Ganti ke transfer manual"}
      </Button>
      {!detail.methodMutable && (
        <p className="mt-2 text-xs text-amber-700">
          Metode terkunci karena sudah ada tagihan / bukti. Hubungi support untuk pembatalan.
        </p>
      )}
    </section>
  );
}

// Legacy FlipActionCard — disabled karena VA/QRIS under maintenance.
// Disimpan untuk dokumentasi struktur; tidak di-render dimanapun.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function FlipActionCard({
  detail,
  onChanged,
}: {
  detail: Detail;
  onChanged: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const signed = !!detail.agreementSignedAt;

  const generate = async () => {
    setErr(null);
    setBusy(true);
    try {
      const r = await fetch(`/api/purchases/${detail.id}/generate-bill`, { method: "POST" });
      const j = await r.json();
      if (!j.ok) {
        setErr(j.error?.message ?? "Gagal generate VA/QRIS");
        return;
      }
      await onChanged();
      // Send user to Flip payment page (sim or real)
      window.location.href = j.data.paymentUrl;
    } finally {
      setBusy(false);
    }
  };

  const goExisting = () => {
    if (detail.flip.paymentUrl) {
      window.location.href = detail.flip.paymentUrl;
    }
  };

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-base font-semibold text-slate-900">Bayar via VA / QRIS</h3>
      <p className="mt-1 text-xs text-slate-500">
        Anda akan diarahkan ke halaman Flip untuk memilih bank Virtual Account atau scan QRIS.
        Pembayaran terverifikasi otomatis dalam beberapa detik setelah transfer.
      </p>

      {err && (
        <p className="mt-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {err}
        </p>
      )}

      <div className="mt-4">
        {detail.flip.hasBill && detail.flip.paymentUrl ? (
          <Button onClick={goExisting} className="w-full sm:w-auto">
            <Wallet className="mr-1 h-4 w-4" /> Lanjut bayar (VA/QRIS sudah dibuat)
          </Button>
        ) : (
          <Button
            onClick={generate}
            disabled={!signed || busy}
            className="w-full sm:w-auto"
          >
            <Wallet className="mr-1 h-4 w-4" />
            {busy ? "Memproses…" : "Generate VA / QRIS & bayar"}
          </Button>
        )}
        {!signed && (
          <p className="mt-2 text-xs text-amber-700">
            Tanda tangani perjanjian dulu untuk mengaktifkan tombol ini.
          </p>
        )}
      </div>
    </section>
  );
}

function ManualActionCard({
  detail,
  bank,
  isAwaitingReview,
  isFailed,
  onChanged,
}: {
  detail: Detail;
  bank: BankConfig;
  isAwaitingReview: boolean;
  isFailed: boolean;
  onChanged: () => Promise<void> | void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState<"norek" | "amount" | null>(null);
  const signed = !!detail.agreementSignedAt;

  const copy = async (text: string, kind: "norek" | "amount") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      // ignore
    }
  };

  const submit = async () => {
    if (!file) return;
    setErr(null);
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("proof", file);
      const r = await fetch(`/api/purchases/${detail.id}/proof`, {
        method: "POST",
        body: fd,
      });
      const j = await r.json();
      if (!j.ok) {
        setErr(j.error?.message ?? "Upload bukti gagal");
        return;
      }
      setFile(null);
      await onChanged();
    } finally {
      setSubmitting(false);
    }
  };

  if (isAwaitingReview) {
    return (
      <section className="rounded-2xl border border-accent2-200 bg-accent2-50 p-5 text-sm text-accent2-900 shadow-e1">
        <p className="flex items-center gap-2 text-base font-semibold">
          <Clock className="h-5 w-5" /> Menunggu verifikasi admin
        </p>
        <p className="mt-2">
          Bukti pembayaran sudah kami terima
          {detail.manualTransfer?.proofUploadedAt && (
            <>
              {" "}
              pada{" "}
              {new Date(detail.manualTransfer.proofUploadedAt).toLocaleString("id-ID")}
            </>
          )}
          . Tim kami akan memverifikasi maksimal 1×24 jam kerja. Anda akan menerima email +
          WhatsApp begitu disetujui.
        </p>
        <details className="mt-3 text-xs">
          <summary className="cursor-pointer text-accent2-700 hover:underline">
            Upload ulang bukti
          </summary>
          <div className="mt-3 space-y-3">
            <FileDropzone
              accept="image/jpeg,image/png,application/pdf"
              maxBytes={5 * 1024 * 1024}
              file={file}
              onChange={setFile}
              hint="JPG / PNG / PDF, maks 5MB"
            />
            {err && (
              <p className="rounded-md bg-destructive/10 px-3 py-2 text-destructive">{err}</p>
            )}
            <Button onClick={submit} disabled={!file || submitting} size="sm">
              {submitting ? "Mengirim…" : "Ganti bukti pembayaran"}
            </Button>
          </div>
        </details>
      </section>
    );
  }

  return (
    <>
      <Card variant="glass" className="p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-navy-900">
          <Banknote className="h-4 w-4 text-accent2-600" />
          Transfer ke rekening berikut
        </div>

        <dl className="mt-4 space-y-3">
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Bank</dt>
            <dd className="mt-0.5 text-base font-semibold text-slate-900">{bank.bank}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">No. Rekening</dt>
            <dd className="mt-0.5 flex items-center gap-2">
              <span className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                {bank.accountNumber}
              </span>
              <button
                type="button"
                onClick={() => copy(bank.accountNumber, "norek")}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
              >
                {copied === "norek" ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" /> Tersalin
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> Salin
                  </>
                )}
              </button>
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Atas Nama</dt>
            <dd className="mt-0.5 text-base font-medium text-slate-900">{bank.accountName}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Nominal Transfer</dt>
            <dd className="mt-0.5 flex items-center gap-2">
              <span className="font-mono text-lg font-bold tabular-nums text-accent2-700">
                {formatIDR(detail.amount)}
              </span>
              <button
                type="button"
                onClick={() => copy(String(detail.amount), "amount")}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
              >
                {copied === "amount" ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" /> Tersalin
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> Salin
                  </>
                )}
              </button>
            </dd>
          </div>
        </dl>

        {bank.instructions && (
          <p className="mt-4 rounded-md border-l-2 border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {bank.instructions}
          </p>
        )}
      </Card>

      {isFailed && detail.manualTransfer?.rejectionReason && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4" /> Bukti sebelumnya ditolak
          </p>
          <p className="mt-1">{detail.manualTransfer.rejectionReason}</p>
          <p className="mt-2 text-xs">
            Pembelian ini sudah tidak aktif. Lakukan pembelian baru lewat katalog.
          </p>
        </div>
      )}

      {!isFailed && (
        <Card variant="glass" className="p-5">
          <h3 className="text-sm font-semibold text-navy-900">Upload bukti pembayaran</h3>
          <p className="mt-1 text-xs text-slate-500">
            Foto / scan struk ATM, screenshot mobile banking, atau slip teller. Maks 5MB.
          </p>
          <div className="mt-4">
            <FileDropzone
              accept="image/jpeg,image/png,application/pdf"
              maxBytes={5 * 1024 * 1024}
              file={file}
              onChange={setFile}
              hint="JPG / PNG / PDF"
            />
          </div>

          {err && (
            <p className="mt-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {err}
            </p>
          )}

          {!signed && (
            <p className="mt-3 text-xs text-amber-700">
              Tanda tangani perjanjian dulu untuk mengaktifkan tombol kirim.
            </p>
          )}

          <div className="mt-5 flex justify-end">
            <Button
              variant="clay"
              onClick={submit}
              disabled={!signed || !file || submitting}
              className="min-w-[180px]"
            >
              {submitting ? "Mengirim…" : "Kirim bukti pembayaran"}
            </Button>
          </div>
        </Card>
      )}
    </>
  );
}
