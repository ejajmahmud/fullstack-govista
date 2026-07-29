import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Trash2, Upload, UserPlus } from "lucide-react";
import { PACKAGE_TYPES, type PackageType } from "@/lib/db/types";
import { cn, formatIDR } from "@/lib/utils";

type WpaOption = { id: string; name: string; email: string | null };

const TYPE_LABEL: Record<PackageType, string> = {
  education: "Education",
  signal: "Signal",
  ea: "EA / Auto Trade",
  combo: "Combo",
};

export type ProductFormValue = {
  id?: string;
  name: string;
  type: PackageType;
  description: string;
  price: number;
  durationDays: number;
  performanceFeePct: number | "";
  headCoordinatorCommissionPct: number | "";
  developerCommissionPct: number | "";
  features: string[];
  isActive: boolean;
  imageKey: string | null;
  responsiblePersonId: string;
  nomenclature: string;
};

const EMPTY: ProductFormValue = {
  name: "",
  type: "signal",
  description: "",
  price: 0,
  durationDays: 30,
  performanceFeePct: "",
  headCoordinatorCommissionPct: "",
  developerCommissionPct: "",
  features: [],
  isActive: true,
  imageKey: null,
  responsiblePersonId: "",
  nomenclature: "000",
};

export function ProductForm({ initial }: { initial?: ProductFormValue }) {
  const router = useRouter();
  const [form, setForm] = useState<ProductFormValue>(initial ?? EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wpaList, setWpaList] = useState<WpaOption[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const isEdit = !!form.id;

  // Load list WPA; kalau create dan responsiblePersonId masih kosong,
  // pre-select Admin Govista (atau WPA pertama kalau Admin Govista belum ada).
  useEffect(() => {
    let aborted = false;
    fetch("/api/admin/user-wpa")
      .then((r) => r.json())
      .then((j) => {
        if (aborted) return;
        const items: WpaOption[] = j.ok ? j.data.items : [];
        setWpaList(items);
        setForm((s) => {
          if (s.responsiblePersonId) return s;
          const admin = items.find((w) => w.name === "Admin Govista");
          const fallback = admin?.id ?? items[0]?.id ?? "";
          return { ...s, responsiblePersonId: fallback };
        });
      });
    return () => {
      aborted = true;
    };
  }, []);

  const setField = <K extends keyof ProductFormValue>(k: K, v: ProductFormValue[K]) =>
    setForm((s) => ({ ...s, [k]: v }));

  const addFeature = () => setForm((s) => ({ ...s, features: [...s.features, ""] }));
  const setFeature = (i: number, v: string) =>
    setForm((s) => ({ ...s, features: s.features.map((f, idx) => (idx === i ? v : f)) }));
  const removeFeature = (i: number) =>
    setForm((s) => ({ ...s, features: s.features.filter((_, idx) => idx !== i) }));

  const submit = async () => {
    setError(null);
    if (!form.name.trim()) {
      setError("Nama wajib");
      return;
    }
    if (!form.description.trim() || form.description.length < 10) {
      setError("Deskripsi minimal 10 karakter");
      return;
    }
    if (form.price < 0) {
      setError("Harga tidak boleh negatif");
      return;
    }
    if (form.durationDays < 1) {
      setError("Durasi minimal 1 hari");
      return;
    }
    if (!form.responsiblePersonId) {
      setError("Penanggung Jawab wajib dipilih");
      return;
    }
    if (!form.nomenclature.trim()) {
      setError("Nomenklatur wajib diisi");
      return;
    }

    setSubmitting(true);
    try {
      const body = {
        name: form.name.trim(),
        type: form.type,
        description: form.description,
        price: form.price,
        durationDays: form.durationDays,
        performanceFeePct: form.performanceFeePct === "" ? undefined : Number(form.performanceFeePct),
        headCoordinatorCommissionPct:
          form.headCoordinatorCommissionPct === "" ? undefined : Number(form.headCoordinatorCommissionPct),
        developerCommissionPct:
          form.developerCommissionPct === "" ? undefined : Number(form.developerCommissionPct),
        features: form.features.map((f) => f.trim()).filter(Boolean),
        isActive: form.isActive,
        responsiblePersonId: form.responsiblePersonId,
        nomenclature: form.nomenclature.trim(),
      };

      const url = isEdit ? `/api/admin/products/${form.id}` : "/api/admin/products";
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

      const newId = isEdit ? form.id! : json.data.id;
      router.replace(`/admin/products/${newId}?saved=1`);
    } finally {
      setSubmitting(false);
    }
  };

  const onPickImage = async (file: File) => {
    if (!form.id) {
      setError("Simpan produk dulu sebelum unggah gambar");
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await fetch(`/api/admin/products/${form.id}/image`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Upload gagal");
        return;
      }
      setForm((s) => ({ ...s, imageKey: json.data.imageKey }));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="clay-sm bg-white p-6">
        <h3 className="text-base font-semibold text-slate-900">Informasi paket</h3>
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="name">Nama paket</Label>
              <Input id="name" value={form.name} onChange={(e) => setField("name", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="type">Tipe</Label>
              <select
                id="type"
                value={form.type}
                onChange={(e) => setField("type", e.target.value as PackageType)}
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
              >
                {PACKAGE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <button
                type="button"
                onClick={() => setField("isActive", !form.isActive)}
                className={cn(
                  "clay-press flex h-10 w-full items-center gap-2 rounded-xl border px-3 text-sm font-medium",
                  form.isActive
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                    : "border-slate-300 bg-slate-50 text-slate-600"
                )}
              >
                <span
                  className={cn(
                    "inline-block h-2 w-2 rounded-full",
                    form.isActive ? "bg-emerald-500" : "bg-slate-400"
                  )}
                />
                {form.isActive ? "Aktif (tampil di katalog)" : "Nonaktif (tersembunyi)"}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description">Deskripsi (markdown didukung)</Label>
            <Textarea
              id="description"
              rows={5}
              value={form.description}
              onChange={(e) => setField("description", e.target.value)}
              placeholder="Penjelasan singkat tentang paket ini…"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="responsible">
                Penanggung Jawab (WPA) <span className="text-rose-600">*</span>
              </Label>
              <div className="flex gap-2">
                <select
                  id="responsible"
                  value={form.responsiblePersonId}
                  onChange={(e) => setField("responsiblePersonId", e.target.value)}
                  disabled={wpaList === null}
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                >
                  {wpaList === null && <option value="">Memuat…</option>}
                  {wpaList !== null && wpaList.length === 0 && (
                    <option value="">(belum ada WPA — tambah dulu)</option>
                  )}
                  {wpaList?.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                      {w.email ? ` · ${w.email}` : ""}
                    </option>
                  ))}
                </select>
                <Link href="/admin/user-wpa" target="_blank">
                  <Button type="button" variant="outline" size="icon" className="rounded-xl" title="Kelola User WPA">
                    <UserPlus className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
              <p className="text-xs text-slate-500">
                Wakil Pialang Berjangka yang bertanggung jawab atas produk ini.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nomenclature">
                Nomenklatur <span className="text-rose-600">*</span>
              </Label>
              <Input
                id="nomenclature"
                value={form.nomenclature}
                onChange={(e) => setField("nomenclature", e.target.value)}
                placeholder="contoh: VSTM-001"
                maxLength={64}
              />
              <p className="text-xs text-slate-500">
                Kode untuk perjanjian. Default <code className="rounded bg-slate-100 px-1 text-[11px]">000</code> — ganti sesuai standar internal.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="price">Harga (IDR)</Label>
              <Input
                id="price"
                type="number"
                inputMode="numeric"
                min={0}
                value={form.price}
                onChange={(e) => setField("price", Number(e.target.value) || 0)}
              />
              <p className="text-xs text-slate-500">
                Tampil ke user: <strong>{formatIDR(form.price)}</strong>
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="duration">Durasi (hari)</Label>
              <Input
                id="duration"
                type="number"
                inputMode="numeric"
                min={1}
                value={form.durationDays}
                onChange={(e) => setField("durationDays", Number(e.target.value) || 0)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pfp">Performance fee % (EA / Phase 3)</Label>
              <Input
                id="pfp"
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={form.performanceFeePct}
                onChange={(e) =>
                  setField(
                    "performanceFeePct",
                    e.target.value === "" ? "" : Number(e.target.value) || 0
                  )
                }
                placeholder="kosongkan jika tidak relevan"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="hcpct">Komisi Koordinator (%)</Label>
              <Input
                id="hcpct"
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={form.headCoordinatorCommissionPct}
                onChange={(e) =>
                  setField(
                    "headCoordinatorCommissionPct",
                    e.target.value === "" ? "" : Number(e.target.value) || 0
                  )
                }
                placeholder="kosongkan jika tanpa komisi"
              />
              <p className="text-xs text-slate-500">
                Dihitung dari nilai nett (setelah PPN) saat pembelian lunas. Isi 0 untuk menonaktifkan.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="devpct">Komisi Developer (%)</Label>
              <Input
                id="devpct"
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={form.developerCommissionPct}
                onChange={(e) =>
                  setField(
                    "developerCommissionPct",
                    e.target.value === "" ? "" : Number(e.target.value) || 0
                  )
                }
                placeholder="kosongkan jika tanpa komisi"
              />
              <p className="text-xs text-slate-500">
                Dihitung dari nilai nett (setelah PPN) saat pembelian lunas. Isi 0 untuk menonaktifkan.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="clay-sm bg-white p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">Fitur unggulan</h3>
          <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={addFeature}>
            <Plus className="mr-1 h-4 w-4" /> Tambah
          </Button>
        </div>
        <p className="mt-1 text-xs text-slate-500">Bullet list yang tampil di halaman detail.</p>
        <div className="mt-4 space-y-2">
          {form.features.length === 0 && (
            <p className="rounded-2xl border border-dashed border-slate-200 p-3 text-center text-sm text-slate-400">
              Belum ada fitur.
            </p>
          )}
          {form.features.map((f, i) => (
            <div key={i} className="flex gap-2">
              <Input
                value={f}
                onChange={(e) => setFeature(i, e.target.value)}
                placeholder={`Fitur #${i + 1}`}
              />
              <Button type="button" variant="ghost" size="icon" onClick={() => removeFeature(i)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          ))}
        </div>
      </section>

      <section className="clay-sm bg-white p-6">
        <h3 className="text-base font-semibold text-slate-900">Gambar produk</h3>
        {!form.id && (
          <p className="mt-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700">
            Simpan dulu paket-nya, lalu kembali untuk unggah gambar.
          </p>
        )}
        {form.id && (
          <div className="mt-4 flex items-start gap-4">
            <div className="flex h-32 w-48 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
              {form.imageKey ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/files/${form.imageKey}`}
                  alt="Product"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-xs text-slate-400">Belum ada gambar</span>
              )}
            </div>
            <div>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onPickImage(f);
                }}
              />
              <Button
                type="button"
                variant="outline"
                className="rounded-xl"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                <Upload className="mr-1 h-4 w-4" />
                {uploading ? "Mengunggah…" : form.imageKey ? "Ganti gambar" : "Unggah gambar"}
              </Button>
              <p className="mt-2 text-xs text-slate-500">JPG / PNG / WEBP · maks 5 MB.</p>
            </div>
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
      )}

      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="outline" className="rounded-xl" onClick={() => router.push("/admin/products")} disabled={submitting}>
          Batal
        </Button>
        <Button type="button" variant="clay" onClick={submit} disabled={submitting}>
          {submitting ? "Menyimpan…" : isEdit ? "Simpan perubahan" : "Buat paket"}
        </Button>
      </div>
    </div>
  );
}

