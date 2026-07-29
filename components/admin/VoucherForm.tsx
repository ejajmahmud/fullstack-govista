import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import toast from "react-hot-toast";

export type VoucherFormValue = {
  id?: string;
  code: string;
  discountPct: number;
  appliesToAllPackages: boolean;
  packageIds: string[];
  validFromLocal: string; // datetime-local
  validUntilLocal: string;
  isActive: boolean;
};

type PackageOption = { id: string; name: string; isActive: boolean };

const EMPTY: VoucherFormValue = {
  code: "",
  discountPct: 10,
  appliesToAllPackages: true,
  packageIds: [],
  validFromLocal: toLocalInputValue(new Date()),
  validUntilLocal: toLocalInputValue(new Date(Date.now() + 30 * 86400_000)),
  isActive: true,
};

function toLocalInputValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function VoucherForm({ initial }: { initial?: VoucherFormValue }) {
  const router = useRouter();
  const [form, setForm] = useState<VoucherFormValue>(initial ?? EMPTY);
  const [packages, setPackages] = useState<PackageOption[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEdit = !!form.id;

  useEffect(() => {
    fetch("/api/admin/products?status=all")
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) {
          setPackages(
            (j.data.items as Array<{ id: string; name: string; isActive: boolean }>).map(
              (p) => ({ id: p.id, name: p.name, isActive: p.isActive })
            )
          );
        } else setPackages([]);
      });
  }, []);

  const setField = <K extends keyof VoucherFormValue>(k: K, v: VoucherFormValue[K]) =>
    setForm((s) => ({ ...s, [k]: v }));

  const togglePackage = (id: string) =>
    setForm((s) => ({
      ...s,
      packageIds: s.packageIds.includes(id)
        ? s.packageIds.filter((x) => x !== id)
        : [...s.packageIds, id],
    }));

  const submit = async () => {
    setError(null);
    if (!form.code.trim()) return setError("Nama / kode voucher wajib");
    if (form.discountPct < 1 || form.discountPct > 100)
      return setError("Diskon harus 1-100%");
    if (!form.appliesToAllPackages && form.packageIds.length === 0)
      return setError("Pilih minimal 1 paket atau aktifkan 'semua paket'");
    const validFrom = new Date(form.validFromLocal);
    const validUntil = new Date(form.validUntilLocal);
    if (isNaN(validFrom.getTime())) return setError("Tanggal mulai tidak valid");
    if (isNaN(validUntil.getTime())) return setError("Tanggal selesai tidak valid");
    if (validUntil <= validFrom)
      return setError("Tanggal selesai harus setelah tanggal mulai");

    setSubmitting(true);
    try {
      const body = {
        code: form.code.trim().toUpperCase(),
        discountPct: form.discountPct,
        appliesToAllPackages: form.appliesToAllPackages,
        packageIds: form.appliesToAllPackages ? [] : form.packageIds,
        validFrom: validFrom.toISOString(),
        validUntil: validUntil.toISOString(),
        isActive: form.isActive,
      };
      const url = isEdit ? `/api/admin/vouchers/${form.id}` : "/api/admin/vouchers";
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
      toast.success(isEdit ? "Voucher diperbarui" : "Voucher dibuat");
      const newId = isEdit ? form.id! : json.data.id;
      router.replace(`/admin/vouchers/${newId}?saved=1`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="clay-sm bg-white p-6">
        <h3 className="text-base font-semibold text-slate-900">Informasi voucher</h3>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="code">
              Nama / Kode voucher <span className="text-rose-600">*</span>
            </Label>
            <Input
              id="code"
              value={form.code}
              onChange={(e) => setField("code", e.target.value.toUpperCase())}
              placeholder="contoh: LEBARAN25"
              className="font-mono uppercase"
              maxLength={32}
            />
            <p className="text-xs text-slate-500">
              Huruf besar otomatis. Inilah yang user ketik untuk redeem.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="discount">
              Diskon (%) <span className="text-rose-600">*</span>
            </Label>
            <Input
              id="discount"
              type="number"
              min={1}
              max={100}
              value={form.discountPct}
              onChange={(e) => setField("discountPct", Number(e.target.value) || 0)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="from">
              Berlaku mulai <span className="text-rose-600">*</span>
            </Label>
            <Input
              id="from"
              type="datetime-local"
              value={form.validFromLocal}
              onChange={(e) => setField("validFromLocal", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="until">
              Berlaku sampai <span className="text-rose-600">*</span>
            </Label>
            <Input
              id="until"
              type="datetime-local"
              value={form.validUntilLocal}
              onChange={(e) => setField("validUntilLocal", e.target.value)}
            />
          </div>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setField("isActive", !form.isActive)}
            className={cn(
              "clay-press flex h-9 items-center gap-2 rounded-xl border px-3 text-sm font-medium",
              form.isActive
                ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                : "border-slate-300 bg-slate-50 text-slate-600"
            )}
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                form.isActive ? "bg-emerald-500" : "bg-slate-400"
              )}
            />
            {form.isActive ? "Aktif" : "Nonaktif"}
          </button>
          <p className="text-xs text-slate-500">
            Voucher nonaktif tidak bisa di-redeem meski masih dalam masa berlaku.
          </p>
        </div>
      </section>

      <section className="clay-sm bg-white p-6">
        <h3 className="text-base font-semibold text-slate-900">Berlaku untuk</h3>

        <label className="clay-press mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-3 hover:bg-slate-50">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={form.appliesToAllPackages}
            onChange={(e) => setField("appliesToAllPackages", e.target.checked)}
          />
          <div>
            <p className="text-sm font-medium text-slate-900">Semua paket (global)</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Voucher bisa dipakai untuk paket manapun.
            </p>
          </div>
        </label>

        {!form.appliesToAllPackages && (
          <div className="mt-4 space-y-2">
            <p className="text-sm font-medium text-slate-900">Pilih paket spesifik</p>
            {packages === null ? (
              <p className="rounded-2xl border border-dashed p-3 text-center text-xs text-slate-400">
                Memuat paket…
              </p>
            ) : packages.length === 0 ? (
              <p className="rounded-2xl border border-dashed p-3 text-center text-xs text-slate-400">
                Belum ada paket.
              </p>
            ) : (
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {packages.map((p) => {
                  const checked = form.packageIds.includes(p.id);
                  return (
                    <li key={p.id}>
                      <label
                        className={cn(
                          "clay-press flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-sm",
                          checked
                            ? "border-navy-300 bg-navy-50"
                            : "border-slate-200 hover:bg-slate-50"
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePackage(p.id)}
                        />
                        <span className="flex-1 truncate">{p.name}</span>
                        {!p.isActive && (
                          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                            arsip
                          </span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="text-xs text-slate-500">
              {form.packageIds.length} paket dipilih.
            </p>
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
      )}

      <div className="flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          className="rounded-xl"
          onClick={() => router.push("/admin/vouchers")}
          disabled={submitting}
        >
          Batal
        </Button>
        <Button type="button" variant="clay" onClick={submit} disabled={submitting}>
          {submitting ? "Menyimpan…" : isEdit ? "Simpan perubahan" : "Buat voucher"}
        </Button>
      </div>
    </div>
  );
}

export { toLocalInputValue };
