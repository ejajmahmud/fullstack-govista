import { useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { Db } from "@/lib/db/client";
import {
  AuditLog,
  KycDocument,
  NotificationLog,
  Purchase,
  ServicePackage,
  Subscription,
  User,
  type AuditAction,
  type KycDocStatus,
  type KycDocType,
  type NotificationChannel,
  type NotificationStatus,
  type PurchaseStatus,
  type SubscriptionStatus,
  type UserRole,
  type UserStatus,
} from "@/lib/db/models";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { UserActionMenu } from "@/components/admin/UserActionMenu";
import { ArrowLeft, Mail, MessageSquare, FileText, ImageIcon, ScrollText, Receipt, ScrollText as ScrollTextIcon } from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";

type AuditEntry = {
  id: string;
  action: AuditAction;
  actorEmail: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
};

type NotifEntry = {
  id: string;
  channel: NotificationChannel;
  topic: string;
  to: string;
  subject: string | null;
  status: NotificationStatus;
  error: string | null;
  sentAt: string | null;
  createdAt: string;
};

type DocEntry = {
  id: string;
  docType: KycDocType;
  status: KycDocStatus;
  fileKey: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  rejectionReason: string | null;
};

type Props = {
  email: string;
  name: string;
  target: {
    id: string;
    email: string;
    fullName: string;
    phone: string;
    role: UserRole;
    status: UserStatus;
    createdAt: string;
    lastLoginAt: string | null;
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
    agreementVersion: string;
    agreementAcceptedAt: string;
  };
  docs: DocEntry[];
  audits: AuditEntry[];
  notifs: NotifEntry[];
  purchases: PurchaseEntry[];
  subscriptions: SubscriptionEntry[];
};

type PurchaseEntry = {
  id: string;
  purchaseNo: string;
  packageName: string;
  packageType: string;
  amount: number;
  status: PurchaseStatus;
  paidAt: string | null;
  createdAt: string;
};

type SubscriptionEntry = {
  id: string;
  packageName: string;
  packageType: string | null;
  status: SubscriptionStatus;
  startDate: string;
  endDate: string;
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "users.read.all")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }

  const id = ctx.params?.id;
  if (typeof id !== "string") return { notFound: true };

  await Db.connect();
  const target = await User.findById(id).lean();
  if (!target) return { notFound: true };

  const [docs, audits, notifs, purchases, subscriptions] = await Promise.all([
    KycDocument.find({ userId: target._id }).sort({ uploadedAt: -1 }).lean(),
    AuditLog.find({ targetUserId: target._id }).sort({ createdAt: -1 }).limit(50).lean(),
    NotificationLog.find({ userId: target._id }).sort({ createdAt: -1 }).limit(50).lean(),
    Purchase.find({ userId: target._id }).sort({ createdAt: -1 }).limit(50).lean(),
    Subscription.find({ userId: target._id }).sort({ createdAt: -1 }).lean(),
  ]);

  // Hydrate package info for subscriptions
  const subPkgIds = Array.from(new Set(subscriptions.map((s) => String(s.packageId))));
  const subPkgs = await ServicePackage.find({ _id: { $in: subPkgIds } })
    .select("name type")
    .lean();
  const subPkgMap = new Map(subPkgs.map((p) => [String(p._id), p]));

  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
      target: {
        id: String(target._id),
        email: target.email,
        fullName: target.fullName,
        phone: target.phone,
        role: target.role,
        status: target.status,
        createdAt: target.createdAt ? new Date(target.createdAt).toISOString() : new Date(0).toISOString(),
        lastLoginAt: target.lastLoginAt ? new Date(target.lastLoginAt).toISOString() : null,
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
        agreementVersion: target.agreementVersion,
        agreementAcceptedAt: target.agreementAcceptedAt
          ? new Date(target.agreementAcceptedAt).toISOString()
          : new Date(0).toISOString(),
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
      audits: audits.map((a) => ({
        id: String(a._id),
        action: a.action,
        actorEmail: a.actorEmail,
        metadata: (a.metadata as Record<string, unknown>) ?? null,
        createdAt: a.createdAt.toISOString(),
      })),
      notifs: notifs.map((n) => ({
        id: String(n._id),
        channel: n.channel,
        topic: n.topic,
        to: n.to,
        subject: n.subject ?? null,
        status: n.status,
        error: n.error ?? null,
        sentAt: n.sentAt ? new Date(n.sentAt).toISOString() : null,
        createdAt: n.createdAt.toISOString(),
      })),
      purchases: purchases.map((p) => ({
        id: String(p._id),
        purchaseNo: p.purchaseNo,
        packageName: p.packageSnapshot.name,
        packageType: p.packageSnapshot.type,
        amount: p.amount,
        status: p.status,
        paidAt: p.paidAt ? new Date(p.paidAt).toISOString() : null,
        createdAt: p.createdAt.toISOString(),
      })),
      subscriptions: subscriptions.map((s) => {
        const pkg = subPkgMap.get(String(s.packageId));
        return {
          id: String(s._id),
          packageName: pkg?.name ?? "(paket dihapus)",
          packageType: pkg?.type ?? null,
          status: s.status,
          startDate: s.startDate.toISOString(),
          endDate: s.endDate.toISOString(),
        };
      }),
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

const STATUS_BADGE: Record<UserStatus, { label: string; cn: string }> = {
  pending_questionnaire: { label: "Kuesioner", cn: "bg-slate-100 text-slate-700 ring-slate-200" },
  pending_activation: { label: "Aktivasi", cn: "bg-blue-50 text-blue-700 ring-blue-200" },
  pending_onboarding: { label: "Onboarding", cn: "bg-indigo-50 text-indigo-700 ring-indigo-200" },
  pending_kyc_review: { label: "Review KYC", cn: "bg-amber-50 text-amber-700 ring-amber-200" },
  active: { label: "Aktif", cn: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  kyc_rejected: { label: "KYC ditolak", cn: "bg-red-50 text-red-700 ring-red-200" },
  suspended: { label: "Ditangguhkan", cn: "bg-rose-50 text-rose-800 ring-rose-200" },
};

const TABS = ["profile", "kyc", "subscriptions", "purchases", "activity", "notifications"] as const;
type Tab = (typeof TABS)[number];

const TAB_LABEL: Record<Tab, string> = {
  profile: "Profil",
  kyc: "KYC",
  subscriptions: "Langganan",
  purchases: "Pembelian",
  activity: "Aktivitas",
  notifications: "Notifikasi",
};

const ACTION_LABEL: Record<AuditAction, string> = {
  "kyc.approve": "KYC disetujui",
  "kyc.reject": "KYC ditolak",
  "user.suspend": "Akun ditangguhkan",
  "user.reinstate": "Akun diaktifkan kembali",
  "user.reset_password": "Password direset",
  "user.resend_activation": "Aktivasi dikirim ulang",
  "user.password_reset_request": "Permintaan reset password",
  "user.password_reset_self": "Reset password mandiri",
  "purchase.approve_manual": "Approve manual transfer",
  "purchase.reject_manual": "Reject manual transfer",
  "role.change": "Perubahan role",
  "user.staff_create": "Staf dibuat",
  "agent.transfer": "Agent dipindah koordinator",
  "commission.approve": "Komisi disetujui",
  "commission.mark_paid": "Komisi dibayar",
  "commission.cancel": "Komisi dibatalkan",
  "support.assign": "Tiket ditugaskan",
  "support.status_change": "Status tiket diubah",
  "support.knowledge_edit": "Basis pengetahuan diubah",
};

export default function AdminUserDetailPage(props: Props) {
  const [tab, setTab] = useState<Tab>("profile");
  const t = props.target;

  return (
    <>
      <div className="mx-auto max-w-5xl space-y-6">
        <Link
          href="/admin/users"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke daftar
        </Link>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">{t.fullName}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {t.email} · {t.phone} · Role: <span className="font-medium">{t.role}</span>
            </p>
          </div>
          <span
            className={cn(
              "inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset",
              STATUS_BADGE[t.status].cn
            )}
          >
            {STATUS_BADGE[t.status].label}
          </span>
        </div>

        <UserActionMenu
          userId={t.id}
          fullName={t.fullName}
          status={t.status}
          isAdminTarget={t.role === "super_admin"}
        />

        <div className="border-b border-slate-200">
          <nav className="-mb-px flex gap-6">
            {TABS.map((k) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={cn(
                  "border-b-2 px-1 py-3 text-sm font-medium transition-colors",
                  tab === k
                    ? "border-ocean-600 text-ocean-700"
                    : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
                )}
              >
                {TAB_LABEL[k]}
                {k === "kyc" && props.docs.length > 0 && (
                  <span className="ml-2 rounded-full bg-slate-100 px-2 text-xs text-slate-600">
                    {props.docs.length}
                  </span>
                )}
                {k === "subscriptions" && props.subscriptions.length > 0 && (
                  <span className="ml-2 rounded-full bg-slate-100 px-2 text-xs text-slate-600">
                    {props.subscriptions.length}
                  </span>
                )}
                {k === "purchases" && props.purchases.length > 0 && (
                  <span className="ml-2 rounded-full bg-slate-100 px-2 text-xs text-slate-600">
                    {props.purchases.length}
                  </span>
                )}
                {k === "activity" && props.audits.length > 0 && (
                  <span className="ml-2 rounded-full bg-slate-100 px-2 text-xs text-slate-600">
                    {props.audits.length}
                  </span>
                )}
                {k === "notifications" && props.notifs.length > 0 && (
                  <span className="ml-2 rounded-full bg-slate-100 px-2 text-xs text-slate-600">
                    {props.notifs.length}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>

        {tab === "profile" && <ProfileTab target={t} />}
        {tab === "kyc" && <KycTab docs={props.docs} target={t} />}
        {tab === "subscriptions" && <SubscriptionsTab subs={props.subscriptions} />}
        {tab === "purchases" && <PurchasesTab purchases={props.purchases} />}
        {tab === "activity" && <ActivityTab audits={props.audits} target={t} />}
        {tab === "notifications" && <NotificationsTab notifs={props.notifs} />}
      </div>
    </>
  );
}

AdminUserDetailPage.getLayout = withDashboardLayout("Detail user");

function Field({ label, value, span2 }: { label: string; value: string; span2?: boolean }) {
  return (
    <div className={span2 ? "sm:col-span-2" : undefined}>
      <dt className="text-xs uppercase tracking-wider text-slate-400">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-slate-900">{value}</dd>
    </div>
  );
}

function ProfileTab({ target: t }: { target: Props["target"] }) {
  return (
    <div className="space-y-4">
      <Card variant="glass" className="rounded-2xl p-6">
        <h3 className="text-base font-semibold text-slate-900">Identitas</h3>
        <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          <Field label="Tanggal lahir" value={t.dateOfBirth ? formatDate(t.dateOfBirth).split(",")[0] : "—"} />
          <Field label="NPWP" value={t.npwp ?? "—"} />
          <Field
            label="Alamat"
            value={
              [t.address.line1, t.address.line2, t.address.city, t.address.province, t.address.postalCode]
                .filter(Boolean)
                .join(", ") || "—"
            }
            span2
          />
          <Field label="Pekerjaan" value={t.occupation ?? "—"} />
          <Field label="Tempat kerja" value={t.employerName ?? "—"} />
          <Field label="Range pendapatan" value={t.incomeRange ?? "—"} />
          <Field
            label="Profil risiko"
            value={t.riskCategory ? `${t.riskCategory} (skor ${t.riskScore})` : "—"}
          />
        </dl>
      </Card>

      <Card variant="glass" className="rounded-2xl p-6">
        <h3 className="text-base font-semibold text-slate-900">Riwayat akun</h3>
        <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          <Field label="Akun terdaftar" value={formatDate(t.createdAt)} />
          <Field label="Login terakhir" value={formatDate(t.lastLoginAt)} />
          <Field label="Kuesioner" value={formatDate(t.questionnaireSubmittedAt)} />
          <Field label="KYC dikirim" value={formatDate(t.kycSubmittedAt)} />
          <Field label="KYC direview" value={formatDate(t.kycReviewedAt)} />
          <Field
            label="Perjanjian"
            value={`${t.agreementVersion} (${formatDate(t.agreementAcceptedAt)})`}
          />
        </dl>
        {t.kycRejectionReason && t.status === "kyc_rejected" && (
          <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <span className="font-medium">Alasan KYC ditolak: </span>
            {t.kycRejectionReason}
          </div>
        )}
      </Card>
    </div>
  );
}

const DOC_LABEL: Record<KycDocType, string> = { ktp: "KTP", selfie: "Selfie dengan KTP" };
const DOC_STATUS_BADGE: Record<KycDocStatus, { label: string; cn: string }> = {
  pending_review: { label: "Pending", cn: "bg-amber-50 text-amber-700 ring-amber-200" },
  approved: { label: "Approved", cn: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  rejected: { label: "Rejected", cn: "bg-red-50 text-red-700 ring-red-200" },
  superseded: { label: "Superseded", cn: "bg-slate-50 text-slate-500 ring-slate-200" },
};

function KycTab({ docs, target: t }: { docs: DocEntry[]; target: Props["target"] }) {
  return (
    <div className="space-y-4">
      {t.status === "pending_kyc_review" && (
        <div className="rounded-md border border-ocean-200 bg-ocean-50 p-4 text-sm text-ocean-800">
          User dalam antrian review KYC.{" "}
          <Link
            href={`/admin/kyc/${t.id}`}
            className="font-medium underline underline-offset-2"
          >
            Buka panel review →
          </Link>
        </div>
      )}
      <Card variant="glass" className="rounded-2xl p-6">
        <h3 className="text-base font-semibold text-slate-900">Dokumen ({docs.length})</h3>
        {docs.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Belum ada dokumen.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {docs.map((d) => {
              const isPdf = d.mimeType === "application/pdf";
              const cfg = DOC_STATUS_BADGE[d.status];
              return (
                <li key={d.id} className="flex items-center gap-4 py-3">
                  <div className="clay-navy flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white">
                    {isPdf ? <FileText className="h-5 w-5" /> : <ImageIcon className="h-5 w-5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <a
                      href={`/api/files/${d.fileKey}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-medium text-slate-900 hover:text-ocean-700 hover:underline"
                    >
                      {DOC_LABEL[d.docType]} — {d.originalFilename}
                    </a>
                    <p className="text-xs text-slate-500">
                      {(d.sizeBytes / 1024 / 1024).toFixed(2)} MB · {d.mimeType} · {formatDate(d.uploadedAt)}
                    </p>
                    {d.rejectionReason && (
                      <p className="mt-1 rounded bg-red-50 px-2 py-1 text-xs text-red-700">
                        {d.rejectionReason}
                      </p>
                    )}
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                      cfg.cn
                    )}
                  >
                    {cfg.label}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

function ActivityTab({ audits, target: t }: { audits: AuditEntry[]; target: Props["target"] }) {
  return (
    <Card variant="glass" className="rounded-2xl p-6">
      <h3 className="text-base font-semibold text-slate-900">Riwayat aktivitas admin</h3>
      <p className="mt-1 text-xs text-slate-500">
        Semua aksi admin terhadap akun ini, dari yang terbaru.
      </p>
      {audits.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">Belum ada aktivitas admin.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {audits.map((a) => (
            <li key={a.id} className="flex gap-3">
              <ScrollText className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900">{ACTION_LABEL[a.action]}</p>
                <p className="text-xs text-slate-500">
                  {a.actorEmail} · {formatDate(a.createdAt)}
                </p>
                {a.metadata && Object.keys(a.metadata).length > 0 && (
                  <pre className="mt-1 max-w-full overflow-x-auto rounded bg-slate-50 p-2 text-xs text-slate-600">
                    {JSON.stringify(a.metadata, null, 2)}
                  </pre>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {t.lastLoginAt && (
        <div className="mt-6 border-t border-slate-100 pt-4">
          <p className="text-xs text-slate-500">
            Login user terakhir: <span className="font-medium text-slate-700">{formatDate(t.lastLoginAt)}</span>
          </p>
        </div>
      )}
    </Card>
  );
}

function NotificationsTab({ notifs }: { notifs: NotifEntry[] }) {
  return (
    <Card variant="glass" className="rounded-2xl p-6">
      <h3 className="text-base font-semibold text-slate-900">Riwayat notifikasi</h3>
      <p className="mt-1 text-xs text-slate-500">Email & WhatsApp yang telah dikirim ke user.</p>
      {notifs.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">Belum ada notifikasi.</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {notifs.map((n) => (
            <li key={n.id} className="flex gap-3 py-3">
              <div className="mt-0.5 shrink-0 text-slate-400">
                {n.channel === "email" ? (
                  <Mail className="h-4 w-4" />
                ) : (
                  <MessageSquare className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900">
                  {n.subject ?? n.topic}
                </p>
                <p className="text-xs text-slate-500">
                  Ke {n.to} · {formatDate(n.createdAt)}
                  {n.sentAt && n.status === "sent" && ` · terkirim ${formatDate(n.sentAt)}`}
                </p>
                {n.error && (
                  <p className="mt-1 rounded bg-red-50 px-2 py-1 text-xs text-red-700">
                    {n.error}
                  </p>
                )}
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                  n.status === "sent" && "bg-emerald-50 text-emerald-700 ring-emerald-200",
                  n.status === "queued" && "bg-amber-50 text-amber-700 ring-amber-200",
                  n.status === "failed" && "bg-red-50 text-red-700 ring-red-200"
                )}
              >
                {n.status}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const PURCHASE_STATUS_BADGE: Record<PurchaseStatus, string> = {
  awaiting_signature: "bg-violet-50 text-violet-700 ring-violet-200",
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  awaiting_review: "bg-ocean-50 text-ocean-700 ring-ocean-200",
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  failed: "bg-red-50 text-red-700 ring-red-200",
  expired: "bg-slate-50 text-slate-500 ring-slate-200",
  refunded: "bg-blue-50 text-blue-700 ring-blue-200",
};

function PurchasesTab({ purchases }: { purchases: PurchaseEntry[] }) {
  return (
    <Card variant="glass" className="rounded-2xl p-6">
      <h3 className="text-base font-semibold text-slate-900">
        Riwayat pembelian ({purchases.length})
      </h3>
      {purchases.length === 0 ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-slate-500">
          <Receipt className="h-4 w-4" /> Belum ada pembelian.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {purchases.map((p) => (
            <li key={p.id} className="flex items-center gap-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900">{p.packageName}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {p.purchaseNo} · {p.packageType} · {formatDate(p.createdAt)}
                  {p.paidAt && ` · paid ${formatDate(p.paidAt)}`}
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold text-slate-900">
                {formatIDR(p.amount)}
              </span>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                  PURCHASE_STATUS_BADGE[p.status]
                )}
              >
                {p.status}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const SUB_STATUS_BADGE: Record<SubscriptionStatus, string> = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  expired: "bg-slate-50 text-slate-500 ring-slate-200",
  cancelled: "bg-rose-50 text-rose-700 ring-rose-200",
};

function SubscriptionsTab({ subs }: { subs: SubscriptionEntry[] }) {
  return (
    <Card variant="glass" className="rounded-2xl p-6">
      <h3 className="text-base font-semibold text-slate-900">
        Langganan ({subs.length})
      </h3>
      {subs.length === 0 ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-slate-500">
          <ScrollTextIcon className="h-4 w-4" /> Belum ada langganan.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {subs.map((s) => {
            const daysLeft = Math.max(
              0,
              Math.ceil((new Date(s.endDate).getTime() - Date.now()) / 86_400_000)
            );
            return (
              <li key={s.id} className="flex items-center gap-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900">{s.packageName}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {s.packageType ?? "—"} · {formatDate(s.startDate).split(",")[0]} –{" "}
                    {formatDate(s.endDate).split(",")[0]}
                    {s.status === "active" && ` · ${daysLeft} hari tersisa`}
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                    SUB_STATUS_BADGE[s.status]
                  )}
                >
                  {s.status}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
