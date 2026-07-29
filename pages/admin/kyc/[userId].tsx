import { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { Db } from "@/lib/db/client";
import { KycDocument, User, type KycDocStatus, type KycDocType, type UserStatus } from "@/lib/db/models";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ArrowLeft, FileText, ImageIcon, Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

type DocSummary = {
  id: string;
  docType: KycDocType;
  status: KycDocStatus;
  fileKey: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  rejectionReason?: string | null;
};

type Props = {
  email: string;
  name: string;
  target: {
    id: string;
    email: string;
    fullName: string;
    phone: string;
    agentLabel: string;
    status: UserStatus;
    createdAt: string;
    questionnaireSubmittedAt: string | null;
    riskScore: number | null;
    riskCategory: "conservative" | "moderate" | "aggressive" | null;
    kycSubmittedAt: string | null;
    kycReviewedAt: string | null;
    kycRejectionReason: string | null;
    dateOfBirth: string | null;
    address: {
      line1: string | null;
      line2: string | null;
      city: string | null;
      province: string | null;
      postalCode: string | null;
    };
    occupation: string | null;
    employerName: string | null;
    incomeRange: string | null;
    npwp: string | null;
  };
  docs: DocSummary[];
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "kyc.review")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }

  const userId = ctx.params?.userId;
  if (typeof userId !== "string") return { notFound: true };

  await Db.connect();
  const target = await User.findById(userId).lean();
  if (!target) return { notFound: true };

  const docs = await KycDocument.find({ userId: target._id }).sort({ uploadedAt: -1 }).lean();

  let agentLabel = "Direct / tanpa agent";
  if (target.referredBy) {
    const ref = await User.findById(target.referredBy).select("role fullName").lean();
    if (ref && ref.role === "agent") agentLabel = ref.fullName;
  }

  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
      target: {
        id: String(target._id),
        email: target.email,
        fullName: target.fullName,
        phone: target.phone,
        agentLabel,
        status: target.status,
        createdAt: target.createdAt.toISOString(),
        questionnaireSubmittedAt: target.questionnaireSubmittedAt
          ? new Date(target.questionnaireSubmittedAt).toISOString()
          : null,
        riskScore: target.riskScore ?? null,
        riskCategory: target.riskCategory ?? null,
        kycSubmittedAt: target.kycSubmittedAt
          ? new Date(target.kycSubmittedAt).toISOString()
          : null,
        kycReviewedAt: target.kycReviewedAt
          ? new Date(target.kycReviewedAt).toISOString()
          : null,
        kycRejectionReason: target.kycRejectionReason ?? null,
        dateOfBirth: target.dateOfBirth ? new Date(target.dateOfBirth).toISOString() : null,
        address: {
          line1: target.address?.line1 ?? null,
          line2: target.address?.line2 ?? null,
          city: target.address?.city ?? null,
          province: target.address?.province ?? null,
          postalCode: target.address?.postalCode ?? null,
        },
        occupation: target.occupation ?? null,
        employerName: target.employerName ?? null,
        incomeRange: target.incomeRange ?? null,
        npwp: target.npwp ?? null,
      },
      docs: docs.map((d) => ({
        id: String(d._id),
        docType: d.docType,
        status: d.status,
        fileKey: d.fileKey,
        originalFilename: d.originalFilename,
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
        uploadedAt: new Date(d.uploadedAt).toISOString(),
        rejectionReason: d.rejectionReason ?? null,
      })),
    },
  };
};

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const DOC_LABEL: Record<KycDocType, string> = {
  ktp: "KTP",
  selfie: "Selfie dengan KTP",
};

export default function AdminKycDetailPage(props: Props) {
  const router = useRouter();
  const reviewable = props.target.status === "pending_kyc_review";

  const [mode, setMode] = useState<"idle" | "approve" | "reject">("idle");
  const [reason, setReason] = useState("");
  const [rejectedTypes, setRejectedTypes] = useState<KycDocType[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleReject = (t: KycDocType) =>
    setRejectedTypes((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
    );

  const submitApprove = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/kyc/${props.target.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "approve" }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Approve gagal");
        return;
      }
      router.replace("/admin/kyc?just_reviewed=approved");
    } finally {
      setSubmitting(false);
    }
  };

  const submitReject = async () => {
    setError(null);
    if (rejectedTypes.length === 0) {
      setError("Pilih minimal satu dokumen yang ditolak");
      return;
    }
    if (reason.trim().length < 5) {
      setError("Alasan minimal 5 karakter");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/kyc/${props.target.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "reject",
          rejectedDocTypes: rejectedTypes,
          reason: reason.trim(),
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Reject gagal");
        return;
      }
      router.replace("/admin/kyc?just_reviewed=rejected");
    } finally {
      setSubmitting(false);
    }
  };

  // Latest pending docs grouped by type for review checkbox
  const pendingByType = new Map<KycDocType, DocSummary>();
  for (const d of props.docs) {
    if (d.status === "pending_review" && !pendingByType.has(d.docType)) {
      pendingByType.set(d.docType, d);
    }
  }
  const pendingTypes = Array.from(pendingByType.keys());

  return (
    <>
      <div className="mx-auto max-w-5xl space-y-6">
        <Link
          href="/admin/kyc"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke antrian
        </Link>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              {props.target.fullName}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {props.target.email} · {props.target.phone}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Agent: <span className="font-medium text-slate-700">{props.target.agentLabel}</span>
            </p>
          </div>
          <StatusBadge status={props.target.status} />
        </div>

        {/* Profile */}
        <Card variant="glass" className="rounded-2xl p-6">
          <h3 className="text-base font-semibold text-slate-900">Profil</h3>
          <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            <Field label="Tanggal lahir" value={props.target.dateOfBirth ? formatDate(props.target.dateOfBirth).split(",")[0] : "—"} />
            <Field label="NPWP" value={props.target.npwp ?? "—"} />
            <Field
              label="Alamat"
              value={
                [
                  props.target.address.line1,
                  props.target.address.line2,
                  props.target.address.city,
                  props.target.address.province,
                  props.target.address.postalCode,
                ]
                  .filter(Boolean)
                  .join(", ") || "—"
              }
              span2
            />
            <Field label="Pekerjaan" value={props.target.occupation ?? "—"} />
            <Field label="Tempat kerja" value={props.target.employerName ?? "—"} />
            <Field label="Range pendapatan" value={props.target.incomeRange ?? "—"} />
            <Field
              label="Profil risiko"
              value={
                props.target.riskCategory
                  ? `${props.target.riskCategory} (skor ${props.target.riskScore})`
                  : "—"
              }
            />
            <Field label="Akun terdaftar" value={formatDate(props.target.createdAt)} />
            <Field label="Kuesioner" value={formatDate(props.target.questionnaireSubmittedAt)} />
            <Field label="KYC dikirim" value={formatDate(props.target.kycSubmittedAt)} />
            {props.target.kycReviewedAt && (
              <Field label="KYC direview" value={formatDate(props.target.kycReviewedAt)} />
            )}
          </dl>
          {props.target.kycRejectionReason && props.target.status === "kyc_rejected" && (
            <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <span className="font-medium">Alasan penolakan terakhir: </span>
              {props.target.kycRejectionReason}
            </div>
          )}
        </Card>

        {/* Documents */}
        <Card variant="glass" className="rounded-2xl p-6">
          <h3 className="text-base font-semibold text-slate-900">Dokumen</h3>
          <p className="mt-1 text-sm text-slate-500">
            Klik pada dokumen untuk membuka di tab baru. Versi superseded juga ditampilkan untuk audit.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {props.docs.length === 0 ? (
              <p className="text-sm text-slate-500">Belum ada dokumen.</p>
            ) : (
              props.docs.map((d) => <DocCard key={d.id} doc={d} />)
            )}
          </div>
        </Card>

        {/* Review actions */}
        {reviewable && (
          <section className="clay-sm rounded-2xl border border-ocean-200 bg-ocean-50/40 p-6">
            <h3 className="text-base font-semibold text-slate-900">Keputusan</h3>

            {mode === "idle" && (
              <div className="mt-4 flex flex-wrap gap-3">
                <Button
                  onClick={() => setMode("approve")}
                  className="bg-emerald-600 hover:bg-emerald-700"
                >
                  <Check className="mr-1 h-4 w-4" /> Approve
                </Button>
                <Button variant="destructive" onClick={() => setMode("reject")}>
                  <X className="mr-1 h-4 w-4" /> Reject
                </Button>
              </div>
            )}

            {mode === "approve" && (
              <div className="mt-4 space-y-3">
                <p className="text-sm text-slate-700">
                  Anda akan menyetujui semua dokumen pending dan mengaktifkan akun{" "}
                  <strong>{props.target.fullName}</strong>. Email & WhatsApp konfirmasi akan dikirim.
                </p>
                <div className="flex gap-2">
                  <Button onClick={submitApprove} disabled={submitting} className="bg-emerald-600 hover:bg-emerald-700">
                    {submitting ? "Memproses…" : "Konfirmasi approve"}
                  </Button>
                  <Button variant="outline" onClick={() => setMode("idle")} disabled={submitting}>
                    Batal
                  </Button>
                </div>
              </div>
            )}

            {mode === "reject" && (
              <div className="mt-4 space-y-4">
                <div>
                  <Label className="mb-2 block">Dokumen yang ditolak</Label>
                  {pendingTypes.length === 0 ? (
                    <p className="text-sm text-slate-500">Tidak ada dokumen pending untuk ditolak.</p>
                  ) : (
                    <div className="space-y-2">
                      {pendingTypes.map((t) => (
                        <label
                          key={t}
                          className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm"
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5"
                            checked={rejectedTypes.includes(t)}
                            onChange={() => toggleReject(t)}
                          />
                          <span>
                            <span className="font-medium text-slate-900">{DOC_LABEL[t]}</span>
                            <span className="block text-xs text-slate-500">
                              {pendingByType.get(t)!.originalFilename}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reason">Alasan penolakan</Label>
                  <Textarea
                    id="reason"
                    rows={4}
                    placeholder="Contoh: Foto KTP buram, NIK tidak terbaca. Mohon ulang dengan pencahayaan lebih baik."
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <p className="text-xs text-slate-500">
                    Pesan ini akan dikirim ke user via email & WhatsApp. Min 5 karakter.
                  </p>
                </div>

                <div className="flex gap-2">
                  <Button variant="destructive" onClick={submitReject} disabled={submitting}>
                    {submitting ? "Memproses…" : "Konfirmasi reject"}
                  </Button>
                  <Button variant="outline" onClick={() => setMode("idle")} disabled={submitting}>
                    Batal
                  </Button>
                </div>
              </div>
            )}

            {error && (
              <div className="mt-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                {error}
              </div>
            )}
          </section>
        )}

        {!reviewable && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            User ini sudah direview (status: <strong>{props.target.status}</strong>) dan tidak dalam antrian.
          </div>
        )}
      </div>
    </>
  );
}

AdminKycDetailPage.getLayout = withDashboardLayout("Review KYC");

function Field({ label, value, span2 }: { label: string; value: string; span2?: boolean }) {
  return (
    <div className={span2 ? "sm:col-span-2" : undefined}>
      <dt className="text-xs uppercase tracking-wider text-slate-400">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-slate-900">{value}</dd>
    </div>
  );
}

function StatusBadge({ status }: { status: UserStatus }) {
  const map: Partial<Record<UserStatus, { label: string; className: string }>> = {
    pending_kyc_review: {
      label: "Menunggu review",
      className: "bg-amber-50 text-amber-700 ring-amber-200",
    },
    active: { label: "Aktif", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
    kyc_rejected: { label: "KYC ditolak", className: "bg-red-50 text-red-700 ring-red-200" },
  };
  const cfg = map[status] ?? { label: status, className: "bg-slate-50 text-slate-700 ring-slate-200" };
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset",
        cfg.className
      )}
    >
      {cfg.label}
    </span>
  );
}

const DOC_STATUS_BADGE: Record<KycDocStatus, { label: string; className: string }> = {
  pending_review: { label: "Pending", className: "bg-amber-50 text-amber-700 ring-amber-200" },
  approved: { label: "Approved", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  rejected: { label: "Rejected", className: "bg-red-50 text-red-700 ring-red-200" },
  superseded: { label: "Superseded", className: "bg-slate-50 text-slate-500 ring-slate-200" },
};

function DocCard({ doc }: { doc: DocSummary }) {
  const url = `/api/files/${doc.fileKey}`;
  const isImage = doc.mimeType.startsWith("image/");
  const isPdf = doc.mimeType === "application/pdf";
  const cfg = DOC_STATUS_BADGE[doc.status];

  return (
    <div
      className={cn(
        "clay-sm overflow-hidden rounded-2xl border bg-white",
        doc.status === "superseded" && "opacity-60"
      )}
    >
      <a href={url} target="_blank" rel="noreferrer" className="block">
        <div className="relative aspect-video bg-slate-100">
          {isImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={DOC_LABEL[doc.docType]} className="h-full w-full object-contain" />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center text-slate-400">
              {isPdf ? <FileText className="h-12 w-12" /> : <ImageIcon className="h-12 w-12" />}
              <p className="mt-2 text-xs">{doc.mimeType}</p>
            </div>
          )}
        </div>
      </a>
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900">{DOC_LABEL[doc.docType]}</p>
            <p className="truncate text-xs text-slate-500">
              {doc.originalFilename} · {(doc.sizeBytes / 1024 / 1024).toFixed(2)} MB
            </p>
            <p className="text-xs text-slate-400">
              Diunggah {new Date(doc.uploadedAt).toLocaleString("id-ID")}
            </p>
          </div>
          <span
            className={cn(
              "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
              cfg.className
            )}
          >
            {cfg.label}
          </span>
        </div>
        {doc.rejectionReason && (
          <p className="mt-2 rounded bg-red-50 px-2 py-1 text-xs text-red-700">
            {doc.rejectionReason}
          </p>
        )}
      </div>
    </div>
  );
}
