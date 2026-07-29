import { useState } from "react";
import { useRouter } from "next/router";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { signOut } from "next-auth/react";
import { authOptions } from "@/lib/auth/options";
import { Db } from "@/lib/db/client";
import { KycDocument, User } from "@/lib/db/models";
import type { KycDocStatus, KycDocType, UserStatus } from "@/lib/db/types";
import { Logo } from "@/components/brand/Logo";
import { MarketLine } from "@/components/brand/MarketLine";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Reveal } from "@/components/ui/Reveal";
import { Label } from "@/components/ui/label";
import { FileDropzone } from "@/components/onboarding/FileDropzone";
import { StatusTimeline, type TimelineStep } from "@/components/kyc-status/StatusTimeline";
import {
  FileText,
  ImageIcon,
  Mail,
  AlertTriangle,
  CheckCircle2,
  Lock,
  RotateCw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PageTitle } from "@/components/PageTitle";

type DocSummary = {
  docType: KycDocType;
  status: KycDocStatus;
  originalFilename: string;
  sizeBytes: number;
  mimeType: string;
  uploadedAt: string;
};

type Props = {
  /** Whether the viewer is the user themselves (logged-in & matching uid) */
  isOwner: boolean;
  /** When true, uid was provided but no auth — show a read-only status view */
  readOnly: boolean;
  uid: string;
  name: string;
  email: string;
  /** Live status from DB — drives which UI is rendered */
  userStatus: UserStatus;
  rejectionReason: string | null;
  createdAt: string;
  questionnaireSubmittedAt: string | null;
  kycSubmittedAt: string | null;
  kycReviewedAt: string | null;
  docs: DocSummary[];
  justSubmitted: boolean;
};

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const queryUid = typeof ctx.query.uid === "string" ? ctx.query.uid : null;
  const session = await getServerSession(ctx.req, ctx.res, authOptions);

  // Logged-in users always go to /dashboard — the dashboard now embeds the
  // KYC progress / re-upload flow when status !== "active". This page only
  // remains as a read-only public view via ?uid= for non-logged-in requests.
  if (session?.user) {
    return { redirect: { destination: "/dashboard", permanent: false } };
  }

  // From here: not logged in. Require ?uid= to render the public read-only view.
  if (!queryUid) {
    return { redirect: { destination: "/login", permanent: false } };
  }

  await Db.connect();
  const user = await User.findById(queryUid).lean();
  if (!user) {
    return { redirect: { destination: "/login", permanent: false } };
  }

  // Status routing — single source of truth is the DB.
  // Only `pending_kyc_review` and `kyc_rejected` get to render here.
  // Other statuses are nudged toward the right page if possible.
  const status = user.status as UserStatus;
  if (status === "active") {
    return { redirect: { destination: "/dashboard", permanent: false } };
  }
  if (status === "pending_questionnaire") {
    return { redirect: { destination: "/questionnaire", permanent: false } };
  }
  if (status === "pending_onboarding") {
    return { redirect: { destination: "/onboarding", permanent: false } };
  }
  if (status === "pending_activation") {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (status === "suspended") {
    return { redirect: { destination: "/login?suspended=1", permanent: false } };
  }
  // Below here: status is pending_kyc_review or kyc_rejected.

  const docs = await KycDocument.find({
    userId: user._id,
    status: { $in: ["pending_review", "approved", "rejected"] },
  })
    .sort({ uploadedAt: -1 })
    .lean();

  const isOwner = !!session?.user && session.user.id === String(user._id);
  const readOnly = !session?.user;

  return {
    props: {
      isOwner,
      readOnly,
      uid: String(user._id),
      name: user.fullName,
      email: user.email,
      userStatus: status,
      rejectionReason: user.kycRejectionReason ?? null,
      createdAt: user.createdAt.toISOString(),
      questionnaireSubmittedAt: user.questionnaireSubmittedAt
        ? new Date(user.questionnaireSubmittedAt).toISOString()
        : null,
      kycSubmittedAt: user.kycSubmittedAt ? new Date(user.kycSubmittedAt).toISOString() : null,
      kycReviewedAt: user.kycReviewedAt ? new Date(user.kycReviewedAt).toISOString() : null,
      docs: docs.map((d) => ({
        docType: d.docType,
        status: d.status,
        originalFilename: d.originalFilename,
        sizeBytes: d.sizeBytes,
        mimeType: d.mimeType,
        uploadedAt: new Date(d.uploadedAt).toISOString(),
      })),
      justSubmitted: typeof ctx.query.just_submitted === "string",
    },
  };
};

export default function KycStatusPage(props: Props) {
  const router = useRouter();
  const isRejected = props.userStatus === "kyc_rejected";
  const isPending = props.userStatus === "pending_kyc_review";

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
      timestamp: formatDate(props.createdAt),
      state: "done",
    },
    {
      key: "questionnaire",
      title: "Profil risiko terisi",
      description: "Kuesioner risiko sudah Anda isi.",
      timestamp: formatDate(props.questionnaireSubmittedAt),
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
      timestamp: formatDate(props.kycSubmittedAt),
      state: "done",
    },
    {
      key: "review",
      title: isRejected ? "Hasil review: ditolak" : "Sedang direview admin",
      description: isRejected
        ? "Mohon perbaiki dokumen sesuai catatan di bawah dan kirim ulang."
        : "Tim kami akan memverifikasi dalam 1–2 hari kerja.",
      timestamp: isRejected ? formatDate(props.kycReviewedAt) : null,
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
      <PageTitle title="Status KYC" />
    <div className="min-h-screen bg-gradient-to-b from-navy-50 to-white">
      <header className="border-b border-navy-100/60 bg-white/80 backdrop-blur-md">
        <div className="container flex h-16 items-center justify-between">
          <Logo />
          {props.isOwner ? (
            <Button variant="ghost" size="sm" onClick={() => signOut({ callbackUrl: "/" })}>
              Keluar
            </Button>
          ) : props.readOnly ? (
            <Button variant="outline" size="sm" className="rounded-xl" onClick={() => router.push("/login")}>
              <Lock className="mr-1 h-3.5 w-3.5" /> Masuk untuk akses penuh
            </Button>
          ) : null}
        </div>
      </header>

      <main className="container max-w-3xl py-8">
        <Reveal>
          <div className="clay relative overflow-hidden p-7 sm:p-8">
            <MarketLine
              variant="light"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full opacity-60"
            />
            <p className="eyebrow text-accent2-600">Verifikasi KYC</p>
            <h1 className="mt-2 text-display-sm text-navy-900">Status verifikasi KYC</h1>
            <p className="mt-1 text-sm text-slate-500">
              Halo {props.name}, terima kasih telah melengkapi pendaftaran. Berikut progres verifikasi
              akun Anda.
            </p>
          </div>
        </Reveal>

        {props.readOnly && (
          <div className="clay-sm mt-6 flex items-start gap-3 p-4 text-sm text-slate-600">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-navy-400" />
            <p>
              Anda mengakses halaman ini melalui tautan publik tanpa login. Tampilan ini bersifat
              read-only —{" "}
              <button
                type="button"
                onClick={() => router.push("/login")}
                className="font-medium text-accent2-600 hover:underline"
              >
                masuk
              </button>{" "}
              untuk dapat mengirim ulang dokumen jika diperlukan.
            </p>
          </div>
        )}

        {props.justSubmitted && (
          <div className="mt-6 flex items-start gap-3 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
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

        {/* Rejection callout — only when admin has rejected */}
        {isRejected && props.rejectionReason && (
          <div className="mt-6 rounded-2xl border border-red-200 bg-red-50/70 p-5 shadow-e1">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold text-red-900">Dokumen ditolak admin</h2>
                <p className="mt-1 text-xs text-red-700">
                  Direview pada {formatDate(props.kycReviewedAt) ?? "—"}
                </p>
                <div className="mt-3 rounded-xl border border-red-200 bg-white p-3">
                  <p className="text-xs font-medium uppercase tracking-wider text-red-700">
                    Alasan penolakan
                  </p>
                  <p className="mt-1 whitespace-pre-line text-sm text-slate-800">
                    {props.rejectionReason}
                  </p>
                </div>
                <p className="mt-3 text-sm text-red-800">
                  Silakan perbaiki dokumen Anda dan kirim ulang melalui form di bawah ini.
                </p>
              </div>
            </div>
          </div>
        )}

        <Reveal index={1} className="mt-8">
        <Card variant="glass" className="p-6">
          <h2 className="eyebrow text-navy-500">Progres</h2>
          <div className="mt-4">
            <StatusTimeline steps={steps} />
          </div>
        </Card>
        </Reveal>

        <Reveal index={2} className="mt-6">
        <Card variant="glass" className="p-6">
          <h2 className="eyebrow text-navy-500">Dokumen Anda</h2>
          <p className="mt-1 text-sm text-slate-500">
            {isPending
              ? "Status setiap dokumen yang sedang direview admin."
              : "Dokumen yang ditolak ditandai merah. Kirim ulang via form di bawah."}
          </p>
          <ul className="mt-4 divide-y divide-navy-100/70">
            {props.docs.length === 0 ? (
              <li className="py-4 text-sm text-slate-500">Belum ada dokumen aktif.</li>
            ) : (
              props.docs.map((d) => (
                <li key={`${d.docType}-${d.uploadedAt}`} className="flex items-center gap-4 py-4">
                  <div className="clay-navy flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white">
                    {d.mimeType === "application/pdf" ? (
                      <FileText className="h-5 w-5" />
                    ) : (
                      <ImageIcon className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-navy-900">
                      {d.docType === "ktp" ? "KTP" : "Selfie dengan KTP"}
                    </p>
                    <p className="truncate font-mono text-xs tabular-nums text-slate-500">
                      {d.originalFilename} · {(d.sizeBytes / 1024 / 1024).toFixed(2)} MB
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Diunggah {formatDate(d.uploadedAt)}
                    </p>
                  </div>
                  <DocStatusBadge status={d.status} />
                </li>
              ))
            )}
          </ul>
        </Card>
        </Reveal>

        {/* Re-upload form — only for owner with rejected status */}
        {isRejected && props.isOwner && (
          <Reveal index={3}>
          <section className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/40 p-6 shadow-e1">
            <p className="eyebrow text-amber-600">Tindakan diperlukan</p>
            <h2 className="mt-1 text-base font-semibold text-navy-900">Kirim ulang dokumen</h2>
            <p className="mt-1 text-sm text-slate-500">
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
          </Reveal>
        )}

        <Reveal index={4}>
        <section className="clay-sm mt-6 p-6">
          <div className="flex items-start gap-3">
            <Mail className="mt-0.5 h-5 w-5 shrink-0 text-navy-400" />
            <div className="text-sm text-slate-600">
              <p className="font-medium text-navy-900">Butuh bantuan?</p>
              <p className="mt-1">
                Bila ada pertanyaan terkait verifikasi, hubungi{" "}
                <a
                  href="mailto:support@govista.local"
                  className="font-medium text-accent2-600 hover:underline"
                >
                  support@govista.local
                </a>
                .
              </p>
            </div>
          </div>
        </section>
        </Reveal>
      </main>
    </div>
    </>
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
