import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft } from "lucide-react";

type Thresholds = { moderate: number; aggressive: number };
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

export default function ScoringPage() {
  const [data, setData] = useState<Thresholds | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/questionnaire/scoring")
      .then((r) => r.json())
      .then((j) => setData(j.ok ? j.data : { moderate: 30, aggressive: 60 }));
  }, []);

  const submit = async () => {
    if (!data) return;
    setError(null);
    if (data.aggressive <= data.moderate) {
      setError("Threshold aggressive harus lebih besar dari moderate");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/questionnaire/scoring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Gagal menyimpan");
        return;
      }
      setSavedAt(new Date());
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="mx-auto max-w-2xl space-y-6">
        <Link
          href="/admin/questionnaire"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali
        </Link>

        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Ambang skor</h2>
          <p className="mt-1 text-sm text-slate-500">
            Kategori profil risiko ditentukan dari total skor jawaban kuesioner.
          </p>
        </div>

        <section className="clay p-6">
          {data === null ? (
            <Skeleton className="h-32 w-full" />
          ) : (
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                <p className="font-medium text-slate-900">Aturan klasifikasi</p>
                <ul className="mt-2 space-y-1 text-xs">
                  <li>
                    <span className="font-medium text-emerald-700">Conservative</span>: skor &lt;{" "}
                    <strong>{data.moderate}</strong>
                  </li>
                  <li>
                    <span className="font-medium text-amber-700">Moderate</span>: skor{" "}
                    <strong>{data.moderate}</strong> – <strong>{data.aggressive - 1}</strong>
                  </li>
                  <li>
                    <span className="font-medium text-red-700">Aggressive</span>: skor ≥{" "}
                    <strong>{data.aggressive}</strong>
                  </li>
                </ul>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="moderate">Threshold moderate</Label>
                  <Input
                    id="moderate"
                    type="number"
                    min={1}
                    value={data.moderate}
                    onChange={(e) => setData({ ...data, moderate: Number(e.target.value) || 0 })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="aggressive">Threshold aggressive</Label>
                  <Input
                    id="aggressive"
                    type="number"
                    min={2}
                    value={data.aggressive}
                    onChange={(e) => setData({ ...data, aggressive: Number(e.target.value) || 0 })}
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
              )}

              {savedAt && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                  Tersimpan {savedAt.toLocaleTimeString("id-ID")}.
                </div>
              )}

              <div className="flex justify-end">
                <Button variant="clay" onClick={submit} disabled={submitting}>
                  {submitting ? "Menyimpan…" : "Simpan"}
                </Button>
              </div>
            </div>
          )}
        </section>

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <strong>Catatan:</strong> Perubahan ambang hanya memengaruhi user baru yang submit kuesioner setelah ini. Profil risiko user existing tetap memakai threshold saat mereka submit.
        </div>
      </div>
    </>
  );
}

ScoringPage.getLayout = withDashboardLayout("Ambang skor risiko");
