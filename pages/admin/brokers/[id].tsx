import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Upload, Plus, ExternalLink, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/components/ui/confirm-dialog";

type Link_ = {
  id: string;
  label: string;
  ibCode: string;
  redirectUrl: string;
  isActive: boolean;
  packageId: string | null;
  packageName: string | null;
};

type Detail = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  logoKey: string | null;
  websiteUrl: string | null;
  ibSupportContact: string | null;
  isActive: boolean;
  links: Link_[];
};

type Props = { email: string; name: string; brokerId: string; justSaved: boolean };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "system.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  const brokerId = ctx.params?.id;
  if (typeof brokerId !== "string") return { notFound: true };
  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
      brokerId,
      justSaved: typeof ctx.query.saved === "string",
    },
  };
};

export default function BrokerDetailPage(props: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [savingMeta, setSavingMeta] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkForm, setLinkForm] = useState({
    label: "",
    ibCode: "",
    redirectUrl: "",
    isActive: true,
  });
  const [submittingLink, setSubmittingLink] = useState(false);

  const load = async () => {
    setDetail(null);
    const r = await fetch(`/api/admin/brokers/${props.brokerId}`);
    const j = await r.json();
    if (j.ok) setDetail(j.data);
  };

  useEffect(() => {
    void load();
  }, [props.brokerId]); // eslint-disable-line react-hooks/exhaustive-deps

  const setMeta = <K extends keyof Detail>(k: K, v: Detail[K]) =>
    setDetail((d) => (d ? { ...d, [k]: v } : d));

  const saveMeta = async () => {
    if (!detail) return;
    setError(null);
    setSavingMeta(true);
    try {
      const r = await fetch(`/api/admin/brokers/${detail.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: detail.name,
          code: detail.code,
          description: detail.description ?? "",
          websiteUrl: detail.websiteUrl || undefined,
          ibSupportContact: detail.ibSupportContact || undefined,
          isActive: detail.isActive,
        }),
      });
      const j = await r.json();
      if (!j.ok) {
        setError(j.error?.message ?? "Gagal");
        return;
      }
      router.replace(`/admin/brokers/${detail.id}?saved=1`);
    } finally {
      setSavingMeta(false);
    }
  };

  const uploadLogo = async (f: File) => {
    if (!detail) return;
    const fd = new FormData();
    fd.append("logo", f);
    const r = await fetch(`/api/admin/brokers/${detail.id}/logo`, { method: "POST", body: fd });
    const j = await r.json();
    if (!j.ok) {
      setError(j.error?.message ?? "Upload gagal");
      return;
    }
    await load();
  };

  const submitLink = async () => {
    if (!detail) return;
    setError(null);
    setSubmittingLink(true);
    try {
      const r = await fetch(`/api/admin/brokers/${detail.id}/links`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(linkForm),
      });
      const j = await r.json();
      if (!j.ok) {
        setError(j.error?.message ?? "Gagal");
        return;
      }
      setShowLinkForm(false);
      setLinkForm({ label: "", ibCode: "", redirectUrl: "", isActive: true });
      await load();
    } finally {
      setSubmittingLink(false);
    }
  };

  const toggleLink = async (link: Link_) => {
    await fetch(`/api/admin/brokers/links/${link.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !link.isActive }),
    });
    await load();
  };

  const deleteLink = async (link: Link_) => {
    const ok = await confirm({
      title: `Hapus link "${link.label}"?`,
      description: "Link IB tidak akan tampil lagi ke user.",
      confirmLabel: "Hapus",
      danger: true,
    });
    if (!ok) return;
    await fetch(`/api/admin/brokers/links/${link.id}`, { method: "DELETE" });
    await load();
  };

  if (detail === null) {
    return (
      <>
        <div className="mx-auto max-w-3xl">
          <Skeleton className="h-96 w-full" />
        </div>
      </>
    );
  }

  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link href="/admin/brokers" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" /> Kembali
        </Link>

        <h2 className="text-2xl font-bold tracking-tight text-slate-900">{detail.name}</h2>

        {props.justSaved && (
          <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            Tersimpan.
          </div>
        )}

        {/* Meta */}
        <section className="clay space-y-4 p-6">
          <h3 className="text-base font-semibold text-slate-900">Informasi broker</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Nama</Label>
              <Input value={detail.name} onChange={(e) => setMeta("name", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Kode</Label>
              <Input className="font-mono" value={detail.code} onChange={(e) => setMeta("code", e.target.value.toLowerCase())} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Deskripsi</Label>
            <Textarea
              rows={3}
              value={detail.description ?? ""}
              onChange={(e) => setMeta("description", e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Website URL</Label>
              <Input value={detail.websiteUrl ?? ""} onChange={(e) => setMeta("websiteUrl", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Kontak IB support</Label>
              <Input value={detail.ibSupportContact ?? ""} onChange={(e) => setMeta("ibSupportContact", e.target.value)} />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" checked={detail.isActive} onChange={(e) => setMeta("isActive", e.target.checked)} />
            Aktif (tampil ke user)
          </label>
          <div className="flex justify-end">
            <Button variant="clay" onClick={saveMeta} disabled={savingMeta}>
              {savingMeta ? "Menyimpan…" : "Simpan"}
            </Button>
          </div>
        </section>

        {/* Logo */}
        <section className="clay space-y-4 p-6">
          <h3 className="text-base font-semibold text-slate-900">Logo</h3>
          <div className="flex items-start gap-4">
            <div className="flex h-24 w-32 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
              {detail.logoKey ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/files/${detail.logoKey}`} alt={detail.name} className="h-full w-full object-contain" />
              ) : (
                <span className="text-xs text-slate-400">Belum ada</span>
              )}
            </div>
            <div>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadLogo(f);
                }}
              />
              <Button variant="outline" className="rounded-xl" onClick={() => fileRef.current?.click()}>
                <Upload className="mr-1 h-4 w-4" /> Upload logo
              </Button>
              <p className="mt-1 text-xs text-slate-500">JPG / PNG / WEBP / SVG · maks 2MB</p>
            </div>
          </div>
        </section>

        {/* Links */}
        <section className="clay overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 p-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">IB Links ({detail.links.length})</h3>
              <p className="text-xs text-slate-500">Tautan IB yang akan dibuka user.</p>
            </div>
            <Button size="sm" variant="clay" onClick={() => setShowLinkForm((v) => !v)}>
              <Plus className="mr-1 h-4 w-4" /> {showLinkForm ? "Tutup" : "Tambah"}
            </Button>
          </div>

          {showLinkForm && (
            <div className="space-y-3 border-b border-slate-100 bg-slate-50/60 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Label</Label>
                  <Input
                    value={linkForm.label}
                    onChange={(e) => setLinkForm({ ...linkForm, label: e.target.value })}
                    placeholder="Buka akun standar"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>IB code</Label>
                  <Input
                    value={linkForm.ibCode}
                    onChange={(e) => setLinkForm({ ...linkForm, ibCode: e.target.value })}
                    placeholder="GOVISTA-001"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Redirect URL (lengkap)</Label>
                <Input
                  value={linkForm.redirectUrl}
                  onChange={(e) => setLinkForm({ ...linkForm, redirectUrl: e.target.value })}
                  placeholder="https://broker.com/register?ib=GOVISTA-001"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setShowLinkForm(false)}>
                  Batal
                </Button>
                <Button size="sm" variant="clay" onClick={submitLink} disabled={submittingLink}>
                  {submittingLink ? "Menyimpan…" : "Simpan link"}
                </Button>
              </div>
            </div>
          )}

          {detail.links.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">Belum ada IB link.</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {detail.links.map((l) => (
                <li key={l.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">{l.label}</p>
                    <p className="font-mono text-xs text-slate-500">
                      ib: {l.ibCode}
                      {l.packageName && ` · paket: ${l.packageName}`}
                    </p>
                    <a
                      href={l.redirectUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-0.5 inline-flex items-center gap-1 text-xs text-ocean-600 hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" /> {l.redirectUrl.slice(0, 70)}
                    </a>
                  </div>
                  <button
                    onClick={() => toggleLink(l)}
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                      l.isActive
                        ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                        : "bg-slate-50 text-slate-500 ring-slate-200"
                    )}
                  >
                    {l.isActive ? "Aktif" : "Nonaktif"}
                  </button>
                  <Button variant="ghost" size="icon" onClick={() => deleteLink(l)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {error && <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
      </div>
    </>
  );
}

BrokerDetailPage.getLayout = withDashboardLayout("Detail Broker");
