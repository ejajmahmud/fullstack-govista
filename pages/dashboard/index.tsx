import { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { Db } from "@/lib/db/client";
import {
  Subscription,
  Purchase,
  UserNotification,
  ServicePackage,
  User,
  KycDocument,
  type KycDocStatus,
  type KycDocType,
} from "@/lib/db/models";
import type { UserRole, UserStatus, PackageType, PurchaseStatus } from "@/lib/db/types";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FileDropzone } from "@/components/onboarding/FileDropzone";
import { StatusTimeline, type TimelineStep } from "@/components/kyc-status/StatusTimeline";
import { WelcomeTour } from "@/components/dashboard/WelcomeTour";
import { Card, CardContent } from "@/components/ui/card";
import { Reveal } from "@/components/ui/Reveal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { MarketLine } from "@/components/brand/MarketLine";
import { Aurora, Constellation } from "@/components/brand/Ornaments";
import { cn, formatIDR } from "@/lib/utils";
import {
  ShoppingBag,
  ScrollText,
  Bell,
  Clock,
  ArrowRight,
  AlertCircle,
  AlertTriangle,
  Sparkles,
  ImageOff,
  CheckCircle2,
  FileSignature,
  CreditCard,
  Calendar,
  FileText,
  ImageIcon,
  RotateCw,
} from "lucide-react";

type SubscriptionCard = {
  id: string;
  packageName: string;
  packageType: PackageType | null;
  imageKey: string | null;
  startDate: string;
  endDate: string;
  daysLeft: number;
};

type PendingPurchase = {
  id: string;
  purchaseNo: string;
  packageName: string;
  amount: number;
  status: Extract<PurchaseStatus, "awaiting_signature" | "pending">;
  signingUrl: string | null;
  paymentUrl: string | null;
  createdAt: string;
};

type RecentNotification = {
  id: string;
  type: string;
  tone: "info" | "success" | "warning" | "error";
  title: string;
  body: string;
  link: string | null;
  createdAt: string;
};

type DocSummary = {
  docType: KycDocType;
  status: KycDocStatus;
  originalFilename: string;
  sizeBytes: number;
  mimeType: string;
  uploadedAt: string;
};

type Props = {
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  /** Set to true when user has cleared status === "active" but not yet completed the tour */
  showTour: boolean;
  /** Came from KYC submit redirect — show success banner */
  justSubmitted: boolean;
  // Active-state props (only populated when status === "active")
  stats: {
    activeSubscriptions: number;
    pendingPurchases: number;
    unreadNotifications: number;
  };
  subscriptions: SubscriptionCard[];
  pendingPurchases: PendingPurchase[];
  recentNotifications: RecentNotification[];
  // Review/rejected props (only populated otherwise)
  kyc: {
    createdAt: string;
    questionnaireSubmittedAt: string | null;
    kycSubmittedAt: string | null;
    kycReviewedAt: string | null;
    rejectionReason: string | null;
    docs: DocSummary[];
  } | null;
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await requireLiveStatus(ctx, "dashboard.read");
  if ("redirect" in result) return result;
  if (result.user.role === "super_admin") {
    return { redirect: { destination: "/admin", permanent: false } };
  }

  await Db.connect();
  const userId = result.user.id;
  const status = result.user.status;
  const justSubmitted = typeof ctx.query.just_submitted === "string";

  // Branch loading: full active view vs minimal kyc-status view.
  if (status !== "active") {
    const [user, docs] = await Promise.all([
      User.findById(userId)
        .select("createdAt questionnaireSubmittedAt kycSubmittedAt kycReviewedAt kycRejectionReason")
        .lean(),
      KycDocument.find({
        userId,
        status: { $in: ["pending_review", "approved", "rejected"] },
      })
        .sort({ uploadedAt: -1 })
        .lean(),
    ]);

    return {
      props: {
        email: result.user.email,
        name: result.user.name,
        role: result.user.role,
        status,
        showTour: false,
        justSubmitted,
        stats: { activeSubscriptions: 0, pendingPurchases: 0, unreadNotifications: 0 },
        subscriptions: [],
        pendingPurchases: [],
        recentNotifications: [],
        kyc: {
          createdAt: user?.createdAt?.toISOString() ?? new Date(0).toISOString(),
          questionnaireSubmittedAt: user?.questionnaireSubmittedAt
            ? new Date(user.questionnaireSubmittedAt).toISOString()
            : null,
          kycSubmittedAt: user?.kycSubmittedAt
            ? new Date(user.kycSubmittedAt).toISOString()
            : null,
          kycReviewedAt: user?.kycReviewedAt ? new Date(user.kycReviewedAt).toISOString() : null,
          rejectionReason: user?.kycRejectionReason ?? null,
          docs: docs.map((d) => ({
            docType: d.docType,
            status: d.status,
            originalFilename: d.originalFilename,
            sizeBytes: d.sizeBytes,
            mimeType: d.mimeType,
            uploadedAt: new Date(d.uploadedAt).toISOString(),
          })),
        },
      },
    };
  }

  // Active state — full dashboard load.
  const now = new Date();
  const [
    activeSubsRaw,
    pendingPurchasesRaw,
    unreadCount,
    recentNotifsRaw,
    activeSubsCount,
    userMeta,
  ] = await Promise.all([
    Subscription.find({ userId, status: "active", endDate: { $gt: now } })
      .sort({ endDate: 1 })
      .limit(6)
      .lean(),
    Purchase.find({
      userId,
      status: { $in: ["awaiting_signature", "pending"] },
      expiresAt: { $gt: now },
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    UserNotification.countDocuments({ userId, readAt: { $exists: false } }),
    UserNotification.find({ userId }).sort({ createdAt: -1 }).limit(4).lean(),
    Subscription.countDocuments({ userId, status: "active", endDate: { $gt: now } }),
    User.findById(userId).select("tourCompletedAt").lean(),
  ]);

  const pkgIds = activeSubsRaw.map((s) => s.packageId);
  const packages = pkgIds.length
    ? await ServicePackage.find({ _id: { $in: pkgIds } })
        .select("_id name type imageKey")
        .lean()
    : [];
  const pkgMap = new Map(packages.map((p) => [String(p._id), p]));

  const subscriptions: SubscriptionCard[] = activeSubsRaw.map((s) => {
    const pkg = pkgMap.get(String(s.packageId));
    const daysLeft = Math.max(
      0,
      Math.ceil((s.endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
    );
    return {
      id: String(s._id),
      packageName: pkg?.name ?? "Paket layanan",
      packageType: (pkg?.type as PackageType) ?? null,
      imageKey: pkg?.imageKey ?? null,
      startDate: s.startDate.toISOString(),
      endDate: s.endDate.toISOString(),
      daysLeft,
    };
  });

  const pendingPurchases: PendingPurchase[] = pendingPurchasesRaw.map((p) => ({
    id: String(p._id),
    purchaseNo: p.purchaseNo,
    packageName: p.packageSnapshot.name,
    amount: p.amount,
    status: p.status as PendingPurchase["status"],
    signingUrl: p.agreementSigningUrl ?? null,
    paymentUrl: p.flip?.paymentUrl ?? null,
    createdAt: p.createdAt.toISOString(),
  }));

  const recentNotifications: RecentNotification[] = recentNotifsRaw.map((n) => ({
    id: String(n._id),
    type: n.type,
    tone: n.tone,
    title: n.title,
    body: n.body,
    link: n.link ?? null,
    createdAt: n.createdAt.toISOString(),
  }));

  return {
    props: {
      email: result.user.email,
      name: result.user.name,
      role: result.user.role,
      status,
      showTour: !userMeta?.tourCompletedAt,
      justSubmitted,
      stats: {
        activeSubscriptions: activeSubsCount,
        pendingPurchases: pendingPurchases.length,
        unreadNotifications: unreadCount,
      },
      subscriptions,
      pendingPurchases,
      recentNotifications,
      kyc: null,
    },
  };
};

const PACKAGE_BADGE: Record<PackageType, { label: string; cn: string }> = {
  education: { label: "Education", cn: "bg-blue-50 text-blue-700 ring-blue-200" },
  signal: { label: "Signal", cn: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  ea: { label: "EA / Auto Trade", cn: "bg-purple-50 text-purple-700 ring-purple-200" },
  combo: { label: "Combo", cn: "bg-amber-50 text-amber-700 ring-amber-200" },
};

const TONE_STYLES: Record<RecentNotification["tone"], string> = {
  info: "bg-blue-50 text-blue-700 ring-blue-100",
  success: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  warning: "bg-amber-50 text-amber-700 ring-amber-100",
  error: "bg-red-50 text-red-700 ring-red-100",
};

function formatDateID(iso: string): string {
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "baru saja";
  if (mins < 60) return `${mins} menit lalu`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} jam lalu`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} hari lalu`;
  return formatDateID(iso);
}

export default function DashboardPage(props: Props) {
  const [tourOpen, setTourOpen] = useState(props.showTour);

  return (
    <>
      <div className="mx-auto max-w-6xl space-y-6">
        <Reveal>
          <div className="clay relative overflow-hidden rounded-3xl border border-navy-100 bg-gradient-to-br from-navy-50/80 via-white to-white px-5 py-5 sm:px-6 sm:py-6">
            <Aurora className="pointer-events-none absolute inset-0 h-full w-full opacity-50" />
            <Constellation className="pointer-events-none absolute -right-2 -top-4 hidden h-32 w-48 opacity-50 sm:block" />
            <MarketLine
              variant="navy"
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full opacity-40"
            />
            <div className="relative">
              <span className="eyebrow text-navy-500">Portal Klien</span>
              <h2 className="mt-1.5 text-display-sm text-navy-900">
                Halo, {props.name || "klien"}
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                {props.status === "active"
                  ? "Selamat datang kembali di portal Vistamaju."
                  : "Verifikasi akun Anda sedang berproses. Berikut status terkini."}
              </p>
            </div>
          </div>
        </Reveal>

        {props.justSubmitted && (
          <div className="clay-sm flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium">Dokumen berhasil dikirim.</p>
              <p className="mt-1">
                Tim kami akan memverifikasi dalam 1–2 hari kerja. Notifikasi akan dikirim ke{" "}
                <span className="font-medium">{props.email}</span>.
              </p>
            </div>
          </div>
        )}

        {props.status === "active" ? (
          <ActiveView {...props} />
        ) : (
          <KycView status={props.status} kyc={props.kyc} email={props.email} />
        )}
      </div>

      {tourOpen && <WelcomeTour onClose={() => setTourOpen(false)} />}
    </>
  );
}

DashboardPage.getLayout = withDashboardLayout("Beranda");

/* ---------- Review / rejected (lock-down) view ---------- */

function KycView({
  status,
  kyc,
  email,
}: {
  status: UserStatus;
  kyc: Props["kyc"];
  email: string;
}) {
  const router = useRouter();
  const isRejected = status === "kyc_rejected";
  const [ktpFile, setKtpFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reupload = async () => {
    setError(null);
    if (!ktpFile || !selfieFile) {
      setError("KTP dan selfie wajib diunggah");
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("ktp", ktpFile);
      fd.append("selfie", selfieFile);
      const res = await fetch("/api/kyc/reupload", { method: "POST", body: fd });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Submit gagal");
        return;
      }
      router.push(json.data.redirect);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const steps: TimelineStep[] = [
    {
      key: "registered",
      title: "Akun terdaftar",
      timestamp: kyc?.createdAt ? formatDateTime(kyc.createdAt) : null,
      state: "done",
    },
    {
      key: "questionnaire",
      title: "Profil risiko terisi",
      description: "Kuesioner risiko sudah Anda isi.",
      timestamp: formatDateTime(kyc?.questionnaireSubmittedAt ?? null),
      state: "done",
    },
    {
      key: "activated",
      title: "Email terverifikasi",
      description: "Akun Anda telah diaktifkan via email.",
      state: "done",
    },
    {
      key: "kyc_submitted",
      title: "Dokumen KYC dikirim",
      description: "Dokumen Anda telah kami terima.",
      timestamp: formatDateTime(kyc?.kycSubmittedAt ?? null),
      state: "done",
    },
    {
      key: "review",
      title: isRejected ? "Hasil review: ditolak" : "Sedang direview admin",
      description: isRejected
        ? "Mohon perbaiki dokumen sesuai catatan di bawah dan kirim ulang."
        : "Tim kami akan memverifikasi dalam 1–2 hari kerja.",
      timestamp: isRejected ? formatDateTime(kyc?.kycReviewedAt ?? null) : null,
      state: isRejected ? "error" : "current",
    },
    {
      key: "approved",
      title: "Akun aktif",
      description: "Setelah disetujui, Anda dapat membeli paket layanan.",
      state: "upcoming",
    },
  ];

  return (
    <>
      {/* Lock notice */}
      <div className="clay-sm flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-sm text-slate-700">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <p>
          Selama proses verifikasi, Anda dapat menjelajah katalog dan informasi lain di portal. Pembelian
          paket akan terbuka setelah KYC disetujui admin.
        </p>
      </div>

      {/* Rejection callout */}
      {isRejected && kyc?.rejectionReason && (
        <div className="clay-sm rounded-2xl border border-red-200 bg-red-50/70 p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-red-900">Dokumen ditolak admin</h2>
              <p className="mt-1 text-xs text-red-700">
                Direview pada {formatDateTime(kyc.kycReviewedAt) ?? "—"}
              </p>
              <div className="mt-3 rounded-xl border border-red-200 bg-white p-3">
                <p className="text-xs font-medium uppercase tracking-wider text-red-700">
                  Alasan penolakan
                </p>
                <p className="mt-1 whitespace-pre-line text-sm text-slate-800">
                  {kyc.rejectionReason}
                </p>
              </div>
              <p className="mt-3 text-sm text-red-800">
                Silakan perbaiki dokumen Anda dan kirim ulang melalui form di bawah ini.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Timeline */}
      <Reveal inView>
      <Card variant="glass">
        <CardContent className="p-6">
        <span className="eyebrow text-navy-500">Status</span>
        <h3 className="mt-1 text-base font-semibold text-navy-900">Progres verifikasi</h3>
        <div className="mt-4">
          <StatusTimeline steps={steps} />
        </div>
        </CardContent>
      </Card>
      </Reveal>

      {/* Documents */}
      <Reveal inView index={1}>
      <Card variant="glass">
        <CardContent className="p-6">
        <h3 className="text-base font-semibold text-navy-900">Dokumen Anda</h3>
        <p className="mt-1 text-sm text-slate-600">
          {isRejected
            ? "Dokumen yang ditolak ditandai merah. Kirim ulang via form di bawah."
            : "Status setiap dokumen yang sedang direview admin."}
        </p>
        <ul className="mt-4 divide-y divide-slate-100">
          {(kyc?.docs ?? []).length === 0 ? (
            <li className="py-4 text-sm text-slate-500">Belum ada dokumen aktif.</li>
          ) : (
            kyc!.docs.map((d) => (
              <li key={`${d.docType}-${d.uploadedAt}`} className="flex items-center gap-4 py-4">
                <div className="clay-accent flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white">
                  {d.mimeType === "application/pdf" ? (
                    <FileText className="h-5 w-5" />
                  ) : (
                    <ImageIcon className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900">
                    {d.docType === "ktp" ? "KTP" : "Selfie dengan KTP"}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {d.originalFilename} · {(d.sizeBytes / 1024 / 1024).toFixed(2)} MB
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Diunggah {formatDateTime(d.uploadedAt)}
                  </p>
                </div>
                <DocStatusBadge status={d.status} />
              </li>
            ))
          )}
        </ul>
        </CardContent>
      </Card>
      </Reveal>

      {/* Re-upload form (rejected only) */}
      {isRejected && (
        <section className="clay-sm rounded-2xl border border-amber-200 bg-amber-50/40 p-6">
          <h3 className="text-base font-semibold text-slate-900">Kirim ulang dokumen</h3>
          <p className="mt-1 text-sm text-slate-600">
            Unggah ulang KTP dan selfie sesuai catatan admin di atas. Profil dan data lain Anda
            tidak perlu diisi ulang.
          </p>
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="ktp-reup">Foto KTP</Label>
              <FileDropzone
                accept="image/jpeg,image/png,application/pdf"
                maxBytes={5 * 1024 * 1024}
                file={ktpFile}
                onChange={setKtpFile}
                hint="JPG/PNG/PDF · maks 5 MB"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="selfie-reup">Selfie dengan KTP</Label>
              <FileDropzone
                accept="image/jpeg,image/png"
                maxBytes={5 * 1024 * 1024}
                file={selfieFile}
                onChange={setSelfieFile}
                hint="JPG/PNG · maks 5 MB"
              />
            </div>
          </div>
          {error && (
            <div className="mt-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}
          <div className="mt-5 flex justify-end">
            <Button variant="clay" onClick={reupload} disabled={submitting}>
              <RotateCw className={cn("mr-2 h-4 w-4", submitting && "animate-spin")} />
              {submitting ? "Mengirim ulang…" : "Kirim ulang dokumen"}
            </Button>
          </div>
        </section>
      )}

      <Reveal inView index={2}>
      <Card variant="glass">
        <CardContent className="p-6">
        <span className="eyebrow text-navy-500">Sambil menunggu</span>
        <h3 className="mt-1 text-base font-semibold text-navy-900">Yang bisa Anda lakukan</h3>
        <p className="mt-0.5 text-sm text-slate-500">
          Notifikasi akan dikirim ke <span className="font-medium">{email}</span> begitu KYC selesai
          direview.
        </p>
        <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <BrowseLink
            href="/dashboard/products"
            icon={<Sparkles className="h-4 w-4 text-emerald-600" />}
            label="Lihat-lihat katalog produk"
            hint="Gambaran paket Education, Signal, EA, dan Combo"
          />
          <BrowseLink
            href="/dashboard/brokers"
            icon={<ScrollText className="h-4 w-4 text-blue-600" />}
            label="Pialang rekomendasi"
            hint="Daftar pialang yang bekerja sama"
          />
          <BrowseLink
            href="/dashboard/profile"
            icon={<CheckCircle2 className="h-4 w-4 text-slate-600" />}
            label="Profil & data KYC"
            hint="Cek data yang sudah Anda lengkapi"
          />
          <BrowseLink
            href="/dashboard/notifications"
            icon={<Bell className="h-4 w-4 text-ocean-600" />}
            label="Notifikasi"
            hint="Riwayat aktivitas akun"
          />
        </ul>
        </CardContent>
      </Card>
      </Reveal>
    </>
  );
}

/* ---------- Active view ---------- */

function ActiveView(props: Props) {
  const hasSubscriptions = props.subscriptions.length > 0;
  const hasPending = props.pendingPurchases.length > 0;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          index={0}
          label="Langganan aktif"
          value={props.stats.activeSubscriptions}
          hint={
            props.stats.activeSubscriptions === 0
              ? "Belum ada langganan"
              : "Akses fitur sesuai paket"
          }
          href="/dashboard/subscriptions"
          icon={<ScrollText className="h-5 w-5 text-emerald-600" />}
        />
        <StatCard
          index={1}
          label="Pesanan butuh aksi"
          value={props.stats.pendingPurchases}
          hint={
            props.stats.pendingPurchases === 0
              ? "Tidak ada pesanan tertunda"
              : "Tanda tangan / pembayaran"
          }
          href="/dashboard/purchases"
          icon={<ShoppingBag className="h-5 w-5 text-amber-600" />}
          highlight={props.stats.pendingPurchases > 0}
        />
        <StatCard
          index={2}
          label="Notifikasi belum dibaca"
          value={props.stats.unreadNotifications}
          hint={
            props.stats.unreadNotifications === 0
              ? "Anda up-to-date"
              : "Tinjau pemberitahuan baru"
          }
          href="/dashboard/notifications"
          icon={<Bell className="h-5 w-5 text-ocean-600" />}
          highlight={props.stats.unreadNotifications > 0}
        />
      </div>

      {hasPending && (
        <Reveal inView index={0}>
        <section className="clay-sm rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-semibold text-amber-900">
                Pesanan Anda menunggu aksi
              </h3>
              <p className="mt-0.5 text-sm text-amber-800">
                Selesaikan tanda tangan perjanjian dan pembayaran untuk mengaktifkan langganan.
              </p>
              <ul className="mt-3 space-y-2">
                {props.pendingPurchases.map((p) => {
                  const isSign = p.status === "awaiting_signature";
                  const target = isSign ? p.signingUrl : p.paymentUrl;
                  return (
                    <li
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {p.packageName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {p.purchaseNo} · {formatIDR(p.amount)}
                        </p>
                      </div>
                      {target ? (
                        <a
                          href={target}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium text-white",
                            isSign
                              ? "bg-violet-600 hover:bg-violet-700"
                              : "bg-emerald-600 hover:bg-emerald-700"
                          )}
                        >
                          {isSign ? (
                            <>
                              <FileSignature className="h-3.5 w-3.5" /> Tanda tangani
                            </>
                          ) : (
                            <>
                              <CreditCard className="h-3.5 w-3.5" /> Bayar
                            </>
                          )}
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400">URL tidak tersedia</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </section>
        </Reveal>
      )}

      <Reveal inView index={1}>
      <Card variant="glass" className="overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4">
          <div>
            <span className="eyebrow text-navy-500">Langganan</span>
            <h3 className="mt-1 text-base font-semibold text-navy-900">Langganan aktif</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Paket yang sedang berjalan dan masa berlakunya.
            </p>
          </div>
          <Link
            href="/dashboard/subscriptions"
            className="text-xs font-medium text-accent2-600 hover:underline"
          >
            Lihat semua →
          </Link>
        </div>

        {!hasSubscriptions ? (
          <div className="relative overflow-hidden p-12 text-center">
            <MarketLine
              variant="light"
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-14 w-full opacity-50"
            />
            <div className="relative">
              <Sparkles className="mx-auto h-10 w-10 text-navy-200" />
              <p className="mt-3 text-sm text-slate-500">
                Belum ada langganan aktif. Pilih paket di katalog untuk mulai.
              </p>
              <Link
                href="/dashboard/products"
                className="clay-accent clay-press mt-4 inline-flex items-center gap-1 rounded-2xl px-4 py-2 text-sm font-medium text-white"
              >
                Lihat katalog <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {props.subscriptions.map((s) => {
              const expiringSoon = s.daysLeft <= 7;
              return (
                <li
                  key={s.id}
                  className="clay-sm clay-press overflow-hidden rounded-2xl border border-zinc-200 bg-white"
                >
                  <div className="relative aspect-video overflow-hidden bg-slate-100">
                    {s.imageKey ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`/api/files/${s.imageKey}`}
                        alt={s.packageName}
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center text-slate-300">
                        <ImageOff className="h-8 w-8" />
                      </div>
                    )}
                    {s.packageType && (
                      <span
                        className={cn(
                          "absolute right-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset",
                          PACKAGE_BADGE[s.packageType].cn
                        )}
                      >
                        {PACKAGE_BADGE[s.packageType].label}
                      </span>
                    )}
                  </div>
                  <div className="p-4">
                    <p className="truncate text-sm font-semibold text-navy-900">
                      {s.packageName}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 font-medium",
                          expiringSoon ? "text-amber-700" : "text-emerald-700"
                        )}
                      >
                        <Clock className="h-3 w-3" />{" "}
                        <span className="font-mono [font-variant-numeric:tabular-nums]">
                          Sisa {s.daysLeft} hari
                        </span>
                      </span>
                      <span className="text-slate-400">
                        <Calendar className="mr-1 inline h-3 w-3" />
                        {formatDateID(s.endDate)}
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      </Reveal>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Reveal inView index={2} className="lg:col-span-2">
        <Card variant="glass" className="overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4">
            <div>
              <span className="eyebrow text-navy-500">Aktivitas</span>
              <h3 className="mt-1 text-base font-semibold text-navy-900">Notifikasi terbaru</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Aktivitas dan pembaruan akun Anda.
              </p>
            </div>
            <Link
              href="/dashboard/notifications"
              className="text-xs font-medium text-accent2-600 hover:underline"
            >
              Lihat semua →
            </Link>
          </div>
          {props.recentNotifications.length === 0 ? (
            <div className="p-10 text-center">
              <Bell className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm text-slate-500">Belum ada notifikasi.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {props.recentNotifications.map((n) => {
                const Body = (
                  <div className="flex items-start gap-3 px-6 py-3">
                    <span
                      className={cn(
                        "mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-1 ring-inset",
                        TONE_STYLES[n.tone]
                      )}
                    >
                      <Bell className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-navy-900">{n.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{n.body}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {relativeTime(n.createdAt)}
                      </p>
                    </div>
                  </div>
                );
                return (
                  <li key={n.id}>
                    {n.link ? (
                      <Link href={n.link} className="block hover:bg-slate-50">
                        {Body}
                      </Link>
                    ) : (
                      Body
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        </Reveal>

        <Reveal inView index={3}>
        <Card variant="glass">
          <CardContent className="p-6">
          <span className="eyebrow text-navy-500">Pintasan</span>
          <h3 className="mt-1 text-base font-semibold text-navy-900">Aksi cepat</h3>
          <p className="mt-0.5 text-xs text-slate-500">Pintasan ke fitur yang sering dipakai.</p>
          <ul className="mt-4 space-y-2">
            <QuickLink
              href="/dashboard/products"
              icon={<Sparkles className="h-4 w-4 text-emerald-600" />}
              label="Lihat katalog produk"
            />
            <QuickLink
              href="/dashboard/purchases"
              icon={<ShoppingBag className="h-4 w-4 text-amber-600" />}
              label="Riwayat pembelian"
            />
            <QuickLink
              href="/dashboard/brokers"
              icon={<Sparkles className="h-4 w-4 text-blue-600" />}
              label="Pialang rekomendasi"
            />
            <QuickLink
              href="/dashboard/profile"
              icon={<CheckCircle2 className="h-4 w-4 text-slate-600" />}
              label="Profil & data KYC"
            />
          </ul>
          </CardContent>
        </Card>
        </Reveal>
      </div>
    </>
  );
}

/* ---------- Reusable bits ---------- */

function StatCard({
  label,
  value,
  hint,
  href,
  icon,
  highlight,
  index = 0,
}: {
  label: string;
  value: number;
  hint: string;
  href: string;
  icon: React.ReactNode;
  highlight?: boolean;
  index?: number;
}) {
  return (
    <Reveal index={index}>
      <Link href={href} className="block h-full">
        <Card
          variant="glass"
          interactive
          className={cn("h-full", highlight && "ring-2 ring-amber-200")}
        >
          <CardContent className="p-5">
            <div className="flex items-start justify-between">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/80 shadow-glass-sm">
                {icon}
              </span>
              {highlight && value > 0 && (
                <span className="rounded-full bg-amber-100/80 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                  Perlu aksi
                </span>
              )}
            </div>
            <p className="mt-4 font-mono text-[32px] font-bold leading-none tracking-tight text-navy-900 [font-variant-numeric:tabular-nums]">
              <AnimatedNumber value={value} />
            </p>
            <p className="mt-2 text-sm font-semibold text-navy-800">{label}</p>
            <p className="mt-0.5 text-xs text-slate-400">{hint}</p>
          </CardContent>
        </Card>
      </Link>
    </Reveal>
  );
}

function QuickLink({
  href,
  icon,
  label,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <li>
      <Link href={href} className="group block">
        <Card
          interactive
          className="flex items-center justify-between px-3 py-2 text-sm text-slate-700"
        >
          <span className="flex items-center gap-2">
            {icon}
            {label}
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5" />
        </Card>
      </Link>
    </li>
  );
}

function BrowseLink({
  href,
  icon,
  label,
  hint,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  hint: string;
}) {
  return (
    <li>
      <Link href={href} className="group block">
        <Card interactive className="flex items-start gap-3 px-3 py-3 text-sm">
          <span className="mt-0.5 shrink-0">{icon}</span>
          <div className="min-w-0 flex-1">
            <p className="font-medium text-slate-800">{label}</p>
            <p className="mt-0.5 text-xs text-slate-500">{hint}</p>
          </div>
          <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" />
        </Card>
      </Link>
    </li>
  );
}

function DocStatusBadge({ status }: { status: KycDocStatus }) {
  const map: Record<KycDocStatus, { label: string; className: string }> = {
    pending_review: {
      label: "Menunggu review",
      className: "bg-amber-50 text-amber-700 ring-amber-200",
    },
    approved: { label: "Disetujui", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
    rejected: { label: "Ditolak", className: "bg-red-50 text-red-700 ring-red-200" },
    superseded: { label: "Diganti", className: "bg-slate-50 text-slate-500 ring-slate-200" },
  };
  const cfg = map[status];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        cfg.className
      )}
    >
      {cfg.label}
    </span>
  );
}
