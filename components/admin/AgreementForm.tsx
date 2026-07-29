import { useState } from "react";
import { useRouter } from "next/router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Eye, Pencil } from "lucide-react";
import type { AgreementKind } from "@/lib/db/types";

export type AgreementPurpose = "registration";

export type AgreementFormValue = {
  id?: string;
  version: string;
  title: string;
  body: string;
  purpose: AgreementPurpose;
  kind: AgreementKind;
  isActive?: boolean;
};

const EMPTY: AgreementFormValue = {
  version: "v1.0",
  title: "",
  body: "",
  purpose: "registration",
  kind: "tos",
};

const KIND_OPTIONS: Array<{ value: AgreementKind; label: string; hint: string }> = [
  {
    value: "tos",
    label: "Syarat & Ketentuan",
    hint: "Popup S&K saat user mendaftar di /register",
  },
  {
    value: "privacy",
    label: "Kebijakan Privasi",
    hint: "Popup Kebijakan Privasi saat user mendaftar di /register",
  },
  {
    value: "legacy",
    label: "Legacy (arsip)",
    hint: "Dokumen lama Perjanjian Layanan v1 — jangan dipakai untuk user baru",
  },
];

export function AgreementForm({
  initial,
  readOnly,
}: {
  initial?: AgreementFormValue;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [form, setForm] = useState<AgreementFormValue>(initial ?? EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const isEdit = !!form.id;

  const setField = <K extends keyof AgreementFormValue>(k: K, v: AgreementFormValue[K]) =>
    setForm((s) => ({ ...s, [k]: v }));

  const submit = async () => {
    setError(null);
    if (!form.version.trim() || !/^v?\d+(\.\d+)*$/i.test(form.version.trim())) {
      setError("Versi harus format v1.0 / v1.0.0 / 2");
      return;
    }
    if (!form.title.trim() || form.title.length < 3) {
      setError("Judul minimal 3 karakter");
      return;
    }
    if (form.body.length < 50) {
      setError("Isi perjanjian minimal 50 karakter");
      return;
    }

    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        version: form.version.trim(),
        title: form.title.trim(),
        body: form.body,
      };
      // Kind + purpose hanya bisa diset saat create — pindah jenis di edit
      // bakal mess up active flow & acceptedCount.
      if (!isEdit) {
        body.kind = form.kind;
        body.purpose = form.purpose;
      }
      const url = isEdit ? `/api/admin/agreements/${form.id}` : "/api/admin/agreements";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Submit gagal");
        return;
      }
      router.replace("/admin/agreements?saved=1");
    } finally {
      setSubmitting(false);
    }
  };

  const currentKind = KIND_OPTIONS.find((o) => o.value === form.kind);

  return (
    <div className="space-y-6">
      {readOnly && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Versi <strong>aktif</strong> bersifat read-only — perubahan akan mengubah perjanjian yang
          sudah disetujui user. Buat versi baru jika ada revisi material.
        </div>
      )}

      <section className="clay-sm bg-white p-6">
        <h3 className="text-base font-semibold text-slate-900">Metadata</h3>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="version">Versi</Label>
            <Input
              id="version"
              placeholder="v1.0"
              value={form.version}
              onChange={(e) => setField("version", e.target.value)}
              disabled={readOnly}
              className="font-mono"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="title">Judul</Label>
            <Input
              id="title"
              placeholder="Syarat & Ketentuan GoVista"
              value={form.title}
              onChange={(e) => setField("title", e.target.value)}
              disabled={readOnly}
            />
          </div>
        </div>

        {!isEdit ? (
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="kind">Jenis dokumen</Label>
            <select
              id="kind"
              value={form.kind}
              onChange={(e) => setField("kind", e.target.value as AgreementKind)}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-ocean-500 focus:outline-none focus:ring-1 focus:ring-ocean-500"
            >
              {KIND_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            {currentKind && (
              <p className="text-xs text-slate-500">{currentKind.hint}</p>
            )}
          </div>
        ) : (
          <p className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <strong>Jenis:</strong> {currentKind?.label ?? form.kind}.{" "}
            Jenis ditetapkan saat create dan tidak dapat diganti.
          </p>
        )}

        <p className="mt-4 rounded-2xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
          <strong>Perjanjian pendaftaran.</strong> S&amp;K dan Kebijakan Privasi yang aktif akan
          tampil sebagai popup di halaman <code>/register</code>. Untuk perjanjian pembelian (TTD via
          e-meterai), kelola via <strong>Perjanjian User</strong> di sidebar.
        </p>
      </section>

      <section className="clay-sm bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-3">
          <h3 className="text-base font-semibold text-slate-900">Isi perjanjian</h3>
          <div className="flex gap-1 rounded-xl border border-slate-200 p-0.5">
            <button
              type="button"
              onClick={() => setTab("edit")}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-medium",
                tab === "edit" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"
              )}
            >
              <Pencil className="h-3 w-3" /> Edit
            </button>
            <button
              type="button"
              onClick={() => setTab("preview")}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-medium",
                tab === "preview" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"
              )}
            >
              <Eye className="h-3 w-3" /> Preview
            </button>
          </div>
        </div>
        <div className="p-6">
          {tab === "edit" ? (
            <Textarea
              rows={20}
              placeholder="Tulis isi perjanjian (markdown didukung — paragraf dipisah baris kosong)…"
              value={form.body}
              onChange={(e) => setField("body", e.target.value)}
              disabled={readOnly}
              className="font-mono text-xs"
            />
          ) : (
            <div className="prose prose-sm prose-slate max-w-none">
              {renderPreview(form.body)}
            </div>
          )}
          <p className="mt-2 text-xs text-slate-400">
            {form.body.length} karakter · paragraf dipisah baris kosong
          </p>
        </div>
      </section>

      {error && <div className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

      {!readOnly && (
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="outline" className="rounded-xl" onClick={() => router.push("/admin/agreements")} disabled={submitting}>
            Batal
          </Button>
          <Button type="button" variant="clay" onClick={submit} disabled={submitting}>
            {submitting ? "Menyimpan…" : isEdit ? "Simpan perubahan" : "Buat draft"}
          </Button>
        </div>
      )}
    </div>
  );
}

function renderPreview(md: string): React.ReactNode {
  if (!md.trim()) {
    return <p className="text-slate-400">Belum ada isi.</p>;
  }
  const blocks = md.trim().split(/\n{2,}/);
  return blocks.map((b, i) => (
    <p key={i} className="whitespace-pre-line">
      {b}
    </p>
  ));
}
