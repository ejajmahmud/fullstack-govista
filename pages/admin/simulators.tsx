import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { env } from "@/lib/env";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Check, X, Clock, ExternalLink } from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";
import { useConfirm } from "@/components/ui/confirm-dialog";

type SimBillStatus = "pending" | "paid" | "failed" | "expired";

type Item = {
  billId: string;
  externalId: string;
  amount: number;
  status: SimBillStatus;
  createdAt: string;
  paidAt: string | null;
  expiresAt: string;
  purchase: { purchaseNo: string; packageName: string; purchaseStatus: string } | null;
  user: { email: string; fullName: string } | null;
};

type Props = {
  email: string;
  name: string;
  flipMode: "simulator" | "real";
  privyMode: "simulator" | "real";
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "system.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
      flipMode: env.FLIP_MODE,
      privyMode: env.PRIVY_MODE,
    },
  };
};

const STATUS_BADGE: Record<SimBillStatus, { label: string; cn: string }> = {
  pending: { label: "Pending", cn: "bg-amber-50 text-amber-700 ring-amber-200" },
  paid: { label: "Paid", cn: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  failed: { label: "Failed", cn: "bg-red-50 text-red-700 ring-red-200" },
  expired: { label: "Expired", cn: "bg-slate-50 text-slate-500 ring-slate-200" },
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

export default function SimulatorsPage(props: Props) {
  const confirm = useConfirm();
  const [items, setItems] = useState<Item[] | null>(null);
  const [filter, setFilter] = useState<SimBillStatus | "all">("all");
  const [working, setWorking] = useState<string | null>(null);

  const load = async () => {
    setItems(null);
    const params = new URLSearchParams();
    if (filter !== "all") params.set("status", filter);
    const r = await fetch(`/api/admin/sim/flip?${params.toString()}`);
    const j = await r.json();
    setItems(j.ok ? j.data.items : []);
  };

  useEffect(() => {
    if (props.flipMode !== "simulator") return;
    void load();
  }, [filter]); // eslint-disable-line react-hooks/exhaustive-deps

  const trigger = async (billId: string, action: "paid" | "failed" | "expired") => {
    if (action !== "paid") {
      const ok = await confirm({
        title: `Trigger ${action} untuk bill ini?`,
        description: `Webhook akan terkirim ke /api/webhooks/flip dengan status ${action}.`,
        confirmLabel: `Trigger ${action}`,
        danger: action === "failed",
      });
      if (!ok) return;
    }
    setWorking(`${billId}:${action}`);
    try {
      await fetch(`/api/sim/flip/${billId}/${action}`, { method: "POST" });
      await load();
    } finally {
      setWorking(null);
    }
  };

  if (props.flipMode !== "simulator") {
    return (
      <>
        <div className="mx-auto max-w-2xl space-y-4">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Simulator</h2>
          <div className="clay-sm bg-white p-6 text-center text-sm text-slate-500">
            Halaman simulator hanya tersedia saat <code>FLIP_MODE=simulator</code>.<br />
            Mode saat ini: <strong>{props.flipMode}</strong>.
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Simulator</h2>
          <p className="mt-1 text-sm text-slate-500">
            Inspect dan trigger Flip simulator bills tanpa harus login sebagai user.
          </p>
        </div>

        <div className="clay-sm border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>Mode aktif:</strong> Flip = <code>{props.flipMode}</code> · Privy ={" "}
          <code>{props.privyMode}</code>. Halaman ini akan auto-disabled saat mode beralih ke{" "}
          <code>real</code>.
        </div>

        <Card variant="glass" className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4">
            <h3 className="text-base font-semibold text-slate-900">Flip bills</h3>
            <div className="flex flex-wrap gap-2">
              {(["all", "pending", "paid", "failed", "expired"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setFilter(s)}
                  className={cn(
                    "rounded-xl border px-3 py-1 text-xs transition-colors",
                    filter === s
                      ? "border-ocean-600 bg-ocean-50 text-ocean-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {items === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Tidak ada bill dengan filter ini. Bill dibuat ketika user klik &quot;Beli paket&quot;.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((b) => {
                const cfg = STATUS_BADGE[b.status];
                const canTrigger = b.status === "pending";
                return (
                  <li key={b.billId} className="px-4 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-slate-700">{b.billId}</span>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                              cfg.cn
                            )}
                          >
                            {cfg.label}
                          </span>
                          <a
                            href={`/sim/flip/${b.billId}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-ocean-600 hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                            hosted page
                          </a>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                          <span>
                            <strong className="text-slate-900">{formatIDR(b.amount)}</strong>
                          </span>
                          <span>
                            {b.purchase ? (
                              <>
                                {b.purchase.purchaseNo} · {b.purchase.packageName}
                              </>
                            ) : (
                              "(no matching purchase)"
                            )}
                          </span>
                          {b.user && (
                            <span>
                              {b.user.fullName} · {b.user.email}
                            </span>
                          )}
                          <span>Created {formatDate(b.createdAt)}</span>
                          {b.paidAt && <span>Paid {formatDate(b.paidAt)}</span>}
                          <span>Expires {formatDate(b.expiresAt)}</span>
                        </div>
                      </div>
                      {canTrigger && (
                        <div className="flex flex-wrap gap-1">
                          <Button
                            size="sm"
                            className="rounded-xl bg-emerald-600 hover:bg-emerald-700"
                            onClick={() => trigger(b.billId, "paid")}
                            disabled={!!working}
                          >
                            <Check className="mr-1 h-3.5 w-3.5" />
                            {working === `${b.billId}:paid` ? "…" : "Paid"}
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="rounded-xl"
                            onClick={() => trigger(b.billId, "failed")}
                            disabled={!!working}
                          >
                            <X className="mr-1 h-3.5 w-3.5" />
                            Failed
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="rounded-xl"
                            onClick={() => trigger(b.billId, "expired")}
                            disabled={!!working}
                          >
                            <Clock className="mr-1 h-3.5 w-3.5" />
                            Expired
                          </Button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <PrivyDocsSection privyMode={props.privyMode} />
      </div>
    </>
  );
}

SimulatorsPage.getLayout = withDashboardLayout("Simulator");

type PrivyDoc = {
  docId: string;
  templateName: string;
  status: "sent" | "viewed" | "signed" | "expired" | "rejected";
  createdAt: string;
  expiresAt: string;
  signedAt: string | null;
  signers: Array<{
    email: string;
    name: string;
    signedAt: string | null;
    signingToken: string;
  }>;
};

const PRIVY_BADGE: Record<PrivyDoc["status"], { label: string; cn: string }> = {
  sent: { label: "Menunggu", cn: "bg-amber-50 text-amber-700 ring-amber-200" },
  viewed: { label: "Dilihat", cn: "bg-blue-50 text-blue-700 ring-blue-200" },
  signed: { label: "Signed", cn: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  expired: { label: "Expired", cn: "bg-slate-50 text-slate-500 ring-slate-200" },
  rejected: { label: "Rejected", cn: "bg-red-50 text-red-700 ring-red-200" },
};

function PrivyDocsSection({ privyMode }: { privyMode: "simulator" | "real" }) {
  const confirm = useConfirm();
  const [docs, setDocs] = useState<PrivyDoc[] | null>(null);
  const [showTest, setShowTest] = useState(false);
  const [testUserId, setTestUserId] = useState("");
  const [testAgreementId, setTestAgreementId] = useState("");
  const [users, setUsers] = useState<Array<{ id: string; email: string; fullName: string }>>([]);
  const [agreements, setAgreements] = useState<Array<{ id: string; version: string; title: string; isActive: boolean }>>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forceSigning, setForceSigning] = useState<string | null>(null);

  const load = async () => {
    if (privyMode !== "simulator") return;
    setDocs(null);
    const r = await fetch("/api/admin/sim/privy");
    const j = await r.json();
    setDocs(j.ok ? j.data.items : []);
  };

  const loadPickers = async () => {
    const [u, a] = await Promise.all([
      fetch("/api/admin/users?status=all&role=user").then((r) => r.json()),
      fetch("/api/admin/agreements").then((r) => r.json()),
    ]);
    if (u.ok) setUsers(u.data.items);
    if (a.ok) setAgreements(a.data.items);
  };

  useEffect(() => {
    void load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submitTest = async () => {
    setError(null);
    if (!testUserId || !testAgreementId) {
      setError("Pilih user + perjanjian dulu");
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch("/api/admin/sim/privy/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: testUserId, agreementId: testAgreementId }),
      });
      const j = await r.json();
      if (!j.ok) {
        setError(j.error?.message ?? "Gagal");
        return;
      }
      setShowTest(false);
      await load();
      // Open signing url in a new tab
      const firstUrl = j.data.signerUrls?.[0]?.url;
      if (firstUrl) window.open(firstUrl, "_blank");
    } finally {
      setSubmitting(false);
    }
  };

  const forceSign = async (docId: string) => {
    const ok = await confirm({
      title: "Force-sign semua signer?",
      description: `Doc ${docId} akan ditandai signed semua signer-nya (admin triage).`,
      confirmLabel: "Force-sign",
    });
    if (!ok) return;
    setForceSigning(docId);
    try {
      await fetch(`/api/admin/sim/privy/${docId}/force-sign`, { method: "POST" });
      await load();
    } finally {
      setForceSigning(null);
    }
  };

  if (privyMode !== "simulator") {
    return (
      <Card variant="glass" className="p-6">
        <h3 className="text-base font-semibold text-slate-900">Privy docs</h3>
        <p className="mt-1 text-sm text-slate-500">
          PRIVY_MODE saat ini <code>{privyMode}</code> — daftar dokumen tidak tersedia.
        </p>
      </Card>
    );
  }

  return (
    <Card variant="glass" className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Privy docs</h3>
          <p className="text-xs text-slate-500">
            Test e-sig flow tanpa harus integrasi consumer code. PDF + e-meterai disimulasikan.
          </p>
        </div>
        <Button
          size="sm"
          variant="clay"
          onClick={() => {
            setShowTest((v) => !v);
            if (!showTest) void loadPickers();
          }}
        >
          {showTest ? "Tutup form" : "Send test agreement"}
        </Button>
      </div>

      {showTest && (
        <div className="space-y-3 border-b border-slate-100 bg-slate-50/60 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">User</label>
              <select
                value={testUserId}
                onChange={(e) => setTestUserId(e.target.value)}
                className="h-9 w-full rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="">— pilih user —</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.email})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Perjanjian</label>
              <select
                value={testAgreementId}
                onChange={(e) => setTestAgreementId(e.target.value)}
                className="h-9 w-full rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="">— pilih versi —</option>
                {agreements.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.version} — {a.title} {a.isActive ? "(aktif)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {error && (
            <div className="rounded-xl bg-destructive/10 p-2 text-xs text-destructive">{error}</div>
          )}
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" className="rounded-xl" onClick={() => setShowTest(false)}>
              Batal
            </Button>
            <Button size="sm" variant="clay" onClick={submitTest} disabled={submitting}>
              {submitting ? "Membuat…" : "Submit & buka link sign"}
            </Button>
          </div>
        </div>
      )}

      {docs === null ? (
        <div className="space-y-2 p-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : docs.length === 0 ? (
        <div className="p-12 text-center text-sm text-slate-500">
          Belum ada dokumen. Klik &quot;Send test agreement&quot; untuk mulai.
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {docs.map((d) => {
            const cfg = PRIVY_BADGE[d.status];
            const allSigned = d.signers.every((s) => !!s.signedAt);
            return (
              <li key={d.docId} className="px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-slate-700">{d.docId}</span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                          cfg.cn
                        )}
                      >
                        {cfg.label}
                      </span>
                      <a
                        href={`/sim/privy/${d.docId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-ocean-600 hover:underline"
                      >
                        hosted page
                      </a>
                      <a
                        href={`/api/sim/privy/${d.docId}/pdf`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-ocean-600 hover:underline"
                      >
                        PDF
                      </a>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {d.templateName} · {new Date(d.createdAt).toLocaleString("id-ID")}
                    </p>
                    <ul className="mt-2 space-y-0.5">
                      {d.signers.map((s) => (
                        <li key={s.email} className="text-xs text-slate-500">
                          <span
                            className={cn(
                              "mr-1",
                              s.signedAt ? "text-emerald-600" : "text-slate-400"
                            )}
                          >
                            {s.signedAt ? "✓" : "○"}
                          </span>
                          {s.name} ({s.email})
                          {!s.signedAt && (
                            <a
                              href={`/sim/privy/${d.docId}?token=${s.signingToken}`}
                              target="_blank"
                              rel="noreferrer"
                              className="ml-2 text-ocean-600 hover:underline"
                            >
                              copy sign link
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {!allSigned && d.status === "sent" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-xl"
                      onClick={() => forceSign(d.docId)}
                      disabled={!!forceSigning}
                    >
                      {forceSigning === d.docId ? "Signing…" : "Force sign all"}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
