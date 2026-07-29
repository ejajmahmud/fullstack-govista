import { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft } from "lucide-react";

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

export default function NewBrokerPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: "",
    code: "",
    description: "",
    websiteUrl: "",
    ibSupportContact: "",
    isActive: true,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const body = {
        ...form,
        description: form.description || undefined,
        websiteUrl: form.websiteUrl || undefined,
        ibSupportContact: form.ibSupportContact || undefined,
      };
      const r = await fetch("/api/admin/brokers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const j = await r.json();
      if (!j.ok) {
        setError(j.error?.message ?? "Gagal");
        return;
      }
      router.replace(`/admin/brokers/${j.data.id}?saved=1`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="mx-auto max-w-2xl space-y-6">
        <Link href="/admin/brokers" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" /> Kembali
        </Link>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Broker baru</h2>

        <section className="clay space-y-4 p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="name">Nama broker</Label>
              <Input id="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="PT Monex Investindo" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="code">Kode (slug)</Label>
              <Input
                id="code"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })}
                placeholder="monex"
                className="font-mono"
              />
              <p className="text-xs text-slate-400">huruf kecil, angka, tanda - saja</p>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="description">Deskripsi</Label>
            <Textarea
              id="description"
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="websiteUrl">Website URL</Label>
              <Input id="websiteUrl" placeholder="https://monex.co.id" value={form.websiteUrl} onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ibSupportContact">Kontak IB support</Label>
              <Input id="ibSupportContact" placeholder="ib@monex.co.id" value={form.ibSupportContact} onChange={(e) => setForm({ ...form, ibSupportContact: e.target.value })} />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
            Aktif (tampil ke user)
          </label>
        </section>

        {error && <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

        <div className="flex justify-end gap-2">
          <Button variant="outline" className="rounded-xl" onClick={() => router.push("/admin/brokers")} disabled={submitting}>
            Batal
          </Button>
          <Button variant="clay" onClick={submit} disabled={submitting}>
            {submitting ? "Menyimpan…" : "Buat broker"}
          </Button>
        </div>
      </div>
    </>
  );
}

NewBrokerPage.getLayout = withDashboardLayout("Broker baru");
