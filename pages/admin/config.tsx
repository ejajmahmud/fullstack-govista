import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Save, Plus, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/components/ui/confirm-dialog";

type Item = {
  key: string;
  value: unknown;
  description: string | null;
  updatedAt: string;
};

type Props = { email: string; name: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "system.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  return { props: { email: session.user.email ?? "", name: session.user.name ?? "" } };
};

const KNOWN_KEYS: Record<
  string,
  { label: string; description: string; sample: string }
> = {
  "risk_score.thresholds": {
    label: "Ambang skor risiko",
    description: "Threshold untuk klasifikasi profil risiko user",
    sample: '{"moderate": 30, "aggressive": 60}',
  },
  "flip.payment_window_hours": {
    label: "Jendela pembayaran Flip",
    description: "Berapa jam bill Flip valid sebelum expired",
    sample: "24",
  },
  "agreement.active_version": {
    label: "Versi perjanjian aktif",
    description: "Cached pointer ke versi perjanjian aktif (deprecated — pakai isActive flag)",
    sample: '"v1.0"',
  },
};

export default function AdminConfigPage() {
  const confirm = useConfirm();
  const [items, setItems] = useState<Item[] | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sweepRunning, setSweepRunning] = useState(false);
  const [sweepResult, setSweepResult] = useState<string | null>(null);

  const load = async () => {
    setItems(null);
    const r = await fetch("/api/admin/config");
    const j = await r.json();
    if (j.ok) {
      setItems(j.data.items);
      const initEdits: Record<string, string> = {};
      for (const it of j.data.items as Item[]) {
        initEdits[it.key] = JSON.stringify(it.value, null, 2);
      }
      setEdits(initEdits);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const save = async (key: string) => {
    setError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(edits[key]);
    } catch {
      setError(`Value untuk "${key}" bukan JSON valid`);
      return;
    }
    setSavingKey(key);
    try {
      const known = KNOWN_KEYS[key];
      const res = await fetch("/api/admin/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key,
          value: parsed,
          description: known?.description,
        }),
      });
      const j = await res.json();
      if (!j.ok) {
        setError(j.error?.message ?? "Gagal menyimpan");
        return;
      }
      await load();
    } finally {
      setSavingKey(null);
    }
  };

  const addNew = () => {
    const key = prompt("Nama config key (mis. flip.retry_attempts):");
    if (!key) return;
    setItems((s) => (s ? [...s, { key, value: null, description: null, updatedAt: new Date().toISOString() }] : s));
    setEdits((s) => ({ ...s, [key]: '""' }));
  };

  const runSweep = async () => {
    const ok = await confirm({
      title: "Jalankan sweep?",
      description:
        "Akan flip purchase pending (>expiresAt) → expired, dan subscription active (>endDate) → expired.",
      confirmLabel: "Jalankan",
    });
    if (!ok) return;
    setSweepResult(null);
    setSweepRunning(true);
    try {
      const r = await fetch("/api/admin/sweep", { method: "POST" });
      const j = await r.json();
      if (!j.ok) {
        setSweepResult("Gagal: " + (j.error?.message ?? ""));
        return;
      }
      setSweepResult(
        `OK · purchases expired: ${j.data.purchasesExpired}, subscriptions expired: ${j.data.subscriptionsExpired}`
      );
    } finally {
      setSweepRunning(false);
    }
  };

  return (
    <>
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Konfigurasi sistem</h2>
            <p className="mt-1 text-sm text-slate-500">
              Edit key-value SystemConfig. Value harus JSON valid.
            </p>
          </div>
          <Button onClick={addNew} variant="outline" className="rounded-xl">
            <Plus className="mr-1 h-4 w-4" /> Key baru
          </Button>
        </div>

        <Card variant="glass" className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Maintenance</h3>
              <p className="mt-1 text-xs text-slate-500">
                Sweep expired purchase &amp; subscription. Idealnya dijadwal cron, tapi bisa
                dipicu manual.
              </p>
            </div>
            <Button onClick={runSweep} variant="outline" disabled={sweepRunning} className="rounded-xl">
              <RefreshCw className={cn("mr-1 h-4 w-4", sweepRunning && "animate-spin")} />
              {sweepRunning ? "Running…" : "Run sweep"}
            </Button>
          </div>
          {sweepResult && (
            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-800">
              {sweepResult}
            </div>
          )}
        </Card>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {items === null ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <div className="space-y-4">
            {items.map((it) => {
              const known = KNOWN_KEYS[it.key];
              return (
                <Card
                  key={it.key}
                  variant="glass"
                  className="p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-sm font-semibold text-slate-900">{it.key}</p>
                      {known && (
                        <p className="mt-0.5 text-xs font-medium text-slate-700">{known.label}</p>
                      )}
                      <p className="mt-0.5 text-xs text-slate-500">
                        {it.description ?? known?.description ?? "—"}
                      </p>
                    </div>
                    <p className="text-xs text-slate-400">
                      Updated{" "}
                      {new Date(it.updatedAt).toLocaleString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  <div className="mt-3 space-y-1.5">
                    <Label htmlFor={`val-${it.key}`} className="text-xs">
                      Value (JSON)
                    </Label>
                    <Textarea
                      id={`val-${it.key}`}
                      rows={4}
                      value={edits[it.key] ?? ""}
                      onChange={(e) =>
                        setEdits((s) => ({ ...s, [it.key]: e.target.value }))
                      }
                      className="font-mono text-xs"
                    />
                    {known && (
                      <p className="text-xs text-slate-400">
                        Contoh: <code className="rounded bg-slate-100 px-1">{known.sample}</code>
                      </p>
                    )}
                  </div>
                  <div className="mt-3 flex justify-end">
                    <Button
                      size="sm"
                      variant="clay"
                      onClick={() => save(it.key)}
                      disabled={savingKey === it.key}
                    >
                      <Save className="mr-1 h-3.5 w-3.5" />
                      {savingKey === it.key ? "Menyimpan…" : "Simpan"}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

AdminConfigPage.getLayout = withDashboardLayout("Konfigurasi");
