import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Plus, CheckCircle2, FileText, Eye, Edit2, FileSignature, ExternalLink } from "lucide-react";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils";

type Tab = "versions" | "signed";

type AgreementPurpose = "registration";
type AgreementKind = "tos" | "privacy" | "legacy";

type VersionItem = {
  id: string;
  version: string;
  title: string;
  isActive: boolean;
  purpose: AgreementPurpose;
  kind: AgreementKind;
  acceptedCount: number;
  createdAt: string;
};

const KIND_BADGE: Record<AgreementKind, { label: string; cn: string }> = {
  tos: {
    label: "Syarat & Ketentuan",
    cn: "bg-blue-50 text-blue-700 ring-blue-200",
  },
  privacy: {
    label: "Kebijakan Privasi",
    cn: "bg-violet-50 text-violet-700 ring-violet-200",
  },
  legacy: {
    label: "Legacy (arsip)",
    cn: "bg-slate-100 text-slate-600 ring-slate-200",
  },
};

type SignedItem = {
  docId: string;
  templateName: string;
  status: "sent" | "viewed" | "signed" | "expired" | "rejected";
  signedAt: string | null;
  expiresAt: string;
  createdAt: string;
  signers: Array<{ name: string; email: string; signedAt: string | null }>;
  purchase: {
    id: string;
    purchaseNo: string;
    packageName: string;
    amount: number;
    status: string;
    agreementVersion: string | null;
  } | null;
  user: { id: string; email: string; fullName: string } | null;
};

type Props = { email: string; name: string; justSaved: boolean; initialTab: Tab };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "system.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  const tab = ctx.query.tab === "signed" ? "signed" : "versions";
  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
      justSaved: typeof ctx.query.saved === "string",
      initialTab: tab,
    },
  };
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatIDR(n: number): string {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
}

const SIGNED_STATUS_BADGE: Record<SignedItem["status"], { label: string; cn: string }> = {
  sent: { label: "Menunggu", cn: "bg-amber-50 text-amber-700 ring-amber-200" },
  viewed: { label: "Dilihat", cn: "bg-blue-50 text-blue-700 ring-blue-200" },
  signed: { label: "Tertandatangani", cn: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  expired: { label: "Kadaluarsa", cn: "bg-slate-50 text-slate-500 ring-slate-200" },
  rejected: { label: "Ditolak", cn: "bg-red-50 text-red-700 ring-red-200" },
};

export default function AgreementsListPage(props: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const [tab, setTab] = useState<Tab>(props.initialTab);
  const [versions, setVersions] = useState<VersionItem[] | null>(null);
  const [signed, setSigned] = useState<SignedItem[] | null>(null);
  const [activating, setActivating] = useState<string | null>(null);

  const loadVersions = async () => {
    setVersions(null);
    const r = await fetch("/api/admin/agreements");
    const j = await r.json();
    setVersions(j.ok ? j.data.items : []);
  };

  const loadSigned = async () => {
    setSigned(null);
    const r = await fetch("/api/admin/agreements/signed");
    const j = await r.json();
    setSigned(j.ok ? j.data.items : []);
  };

  useEffect(() => {
    if (tab === "versions" && versions === null) void loadVersions();
    if (tab === "signed" && signed === null) void loadSigned();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const switchTab = (next: Tab) => {
    setTab(next);
    const url = next === "signed" ? "/admin/agreements?tab=signed" : "/admin/agreements";
    void router.replace(url, undefined, { shallow: true });
  };

  const activate = async (item: VersionItem) => {
    const ok = await confirm({
      title: `Aktifkan ${item.version}?`,
      description:
        "User baru yang mendaftar setelah ini akan menerima versi tersebut. Versi aktif sebelumnya akan dinonaktifkan otomatis.",
      confirmLabel: "Aktifkan",
    });
    if (!ok) return;
    setActivating(item.id);
    try {
      await fetch(`/api/admin/agreements/${item.id}/activate`, { method: "POST" });
      await loadVersions();
    } finally {
      setActivating(null);
    }
  };

  return (
    <>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Perjanjian</h2>
            <p className="mt-1 text-sm text-slate-500">
              Kelola versi perjanjian dan lihat dokumen yang ditandatangani user.
            </p>
          </div>
          {tab === "versions" && (
            <Link href="/admin/agreements/new">
              <Button variant="clay">
                <Plus className="mr-1 h-4 w-4" /> Versi baru
              </Button>
            </Link>
          )}
        </div>

        {/* Tabs */}
        <div className="border-b border-slate-200">
          <nav className="-mb-px flex gap-6">
            <button
              type="button"
              onClick={() => switchTab("versions")}
              className={cn(
                "border-b-2 px-1 pb-3 text-sm font-medium transition-colors",
                tab === "versions"
                  ? "border-emerald-600 text-emerald-700"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
              )}
            >
              Versi perjanjian
            </button>
            <button
              type="button"
              onClick={() => switchTab("signed")}
              className={cn(
                "border-b-2 px-1 pb-3 text-sm font-medium transition-colors",
                tab === "signed"
                  ? "border-emerald-600 text-emerald-700"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
              )}
            >
              Dokumen tanda tangan
            </button>
          </nav>
        </div>

        {props.justSaved && tab === "versions" && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            Perubahan tersimpan.
          </div>
        )}

        {/* Versions tab */}
        {tab === "versions" && (
          <>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-sm text-slate-600">
              <p>
                <strong>Penggunaan (binding):</strong> Halaman <code>/register</code> menampilkan 2 popup:{" "}
                <span className="font-medium text-blue-700">Syarat &amp; Ketentuan</span> dan{" "}
                <span className="font-medium text-violet-700">Kebijakan Privasi</span>.{" "}
                <strong>Hanya satu versi yang dapat aktif per jenis.</strong> User yang sudah
                mendaftar tetap memakai versi yang mereka setujui (snapshot di field{" "}
                <code>agreementVersion</code>). Dokumen <em>legacy</em> dipertahankan untuk audit
                trail user lama, tidak tampil ke user baru.
              </p>
            </div>

            {versions === null ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-24 w-full" />
                ))}
              </div>
            ) : versions.length === 0 ? (
              <div className="clay-sm border border-dashed border-slate-200 p-12 text-center">
                <FileText className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-3 text-sm text-slate-500">Belum ada perjanjian.</p>
              </div>
            ) : (
              <ul className="space-y-3">
                {versions.map((a) => (
                  <li
                    key={a.id}
                    className={cn(
                      "clay-sm p-4",
                      a.isActive && "ring-1 ring-emerald-200"
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-slate-900">
                            {a.version}
                          </span>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                              KIND_BADGE[a.kind].cn
                            )}
                          >
                            {KIND_BADGE[a.kind].label}
                          </span>
                          {a.isActive && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                              <CheckCircle2 className="h-3 w-3" /> Aktif
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-sm font-medium text-slate-700">{a.title}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          Dibuat {formatDate(a.createdAt)}
                          {a.kind !== "legacy" && (
                            <> · Disetujui oleh <strong>{a.acceptedCount}</strong> user</>
                          )}
                          {a.kind === "legacy" && a.acceptedCount > 0 && (
                            <> · <strong>{a.acceptedCount}</strong> user lama pakai versi ini</>
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Link href={`/admin/agreements/${a.id}`}>
                          <Button type="button" variant="outline" size="sm">
                            {a.isActive ? (
                              <>
                                <Eye className="mr-1 h-3.5 w-3.5" /> Lihat
                              </>
                            ) : (
                              <>
                                <Edit2 className="mr-1 h-3.5 w-3.5" /> Edit
                              </>
                            )}
                          </Button>
                        </Link>
                        {!a.isActive && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => activate(a)}
                            disabled={activating === a.id}
                            className="bg-emerald-600 hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                            {activating === a.id ? "Mengaktifkan…" : "Aktifkan"}
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {/* Signed docs tab */}
        {tab === "signed" && (
          <>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-sm text-slate-600">
              <p>
                <strong>Dokumen tanda tangan e-meterai (Privy).</strong> Setiap dokumen yang
                ditandatangani user sebelum pembayaran muncul di sini. Klik dokumen untuk melihat PDF
                final beserta e-meterai-nya.
              </p>
            </div>

            {signed === null ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-24 w-full" />
                ))}
              </div>
            ) : signed.length === 0 ? (
              <div className="clay-sm border border-dashed border-slate-200 p-12 text-center">
                <FileSignature className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-3 text-sm text-slate-500">Belum ada dokumen yang ditandatangani.</p>
              </div>
            ) : (
              <ul className="space-y-3">
                {signed.map((d) => {
                  const cfg = SIGNED_STATUS_BADGE[d.status];
                  return (
                    <li key={d.docId} className="clay-sm p-4">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs text-slate-500">{d.docId}</span>
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                                cfg.cn
                              )}
                            >
                              {cfg.label}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-medium text-slate-800">{d.templateName}</p>

                          {d.purchase && (
                            <p className="mt-1 text-xs text-slate-600">
                              <strong>Pembelian:</strong> {d.purchase.purchaseNo} ·{" "}
                              {d.purchase.packageName} · {formatIDR(d.purchase.amount)} ·{" "}
                              <span className="font-medium capitalize">{d.purchase.status.replace(/_/g, " ")}</span>
                              {d.purchase.agreementVersion && (
                                <> · <code className="font-mono">{d.purchase.agreementVersion}</code></>
                              )}
                            </p>
                          )}

                          <p className="mt-1 text-xs text-slate-500">
                            <strong>Penandatangan:</strong>{" "}
                            {d.signers.map((s) => `${s.name} <${s.email}>`).join(", ")}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            Dibuat {formatDateTime(d.createdAt)}
                            {d.signedAt && ` · Selesai ditandatangani ${formatDateTime(d.signedAt)}`}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <a
                            href={`/api/sim/privy/${d.docId}/pdf`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" /> Lihat PDF
                          </a>
                          <Link
                            href={`/sim/privy/${d.docId}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Detail <ExternalLink className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </>
  );
}

AgreementsListPage.getLayout = withDashboardLayout("Perjanjian");
