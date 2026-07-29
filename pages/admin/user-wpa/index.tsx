import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronRight, IdCard, Plus } from "lucide-react";
import toast from "react-hot-toast";

type Item = {
  id: string;
  name: string;
  email: string | null;
  licenseNumber: string | null;
  createdAt: string;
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

export default function AdminUserWpaPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formLicense, setFormLicense] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const fetchItems = () => {
    setItems(null);
    fetch("/api/admin/user-wpa")
      .then((r) => r.json())
      .then((j) => setItems(j.ok ? j.data.items : []));
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const resetForm = () => {
    setFormName("");
    setFormEmail("");
    setFormLicense("");
    setFormError(null);
  };

  const submit = async () => {
    setFormError(null);
    if (!formName.trim()) {
      setFormError("Nama wajib diisi");
      return;
    }
    if (!formLicense.trim()) {
      setFormError("Nomor Izin WPA wajib diisi");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/user-wpa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formName.trim(),
          email: formEmail.trim() || undefined,
          licenseNumber: formLicense.trim(),
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setFormError(json.error?.message ?? "Gagal menambah WPA");
        return;
      }
      toast.success(`WPA "${formName.trim()}" ditambahkan`);
      resetForm();
      setShowForm(false);
      fetchItems();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">User WPA</h2>
            <p className="mt-1 text-sm text-slate-500">
              Daftar Wakil Pialang Berjangka — penanggung jawab tiap produk untuk perjanjian.
            </p>
          </div>
          <Button variant="clay" onClick={() => setShowForm((v) => !v)}>
            <Plus className="mr-1 h-4 w-4" /> {showForm ? "Tutup" : "Tambah WPA"}
          </Button>
        </div>

        {showForm && (
          <Card variant="glass" className="rounded-2xl p-6">
            <h3 className="text-base font-semibold text-slate-900">WPA baru</h3>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="name">
                  Nama <span className="text-rose-600">*</span>
                </Label>
                <Input
                  id="name"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Nama lengkap WPA"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="license">
                  Nomor Izin WPA <span className="text-rose-600">*</span>
                </Label>
                <Input
                  id="license"
                  value={formLicense}
                  onChange={(e) => setFormLicense(e.target.value)}
                  placeholder="contoh: WPA-12345"
                  maxLength={64}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email">Email (opsional)</Label>
                <Input
                  id="email"
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="email@contoh.com"
                />
              </div>
            </div>
            {formError && (
              <div className="mt-3 rounded-md bg-destructive/10 p-2.5 text-sm text-destructive">
                {formError}
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <Button
                variant="outline"
                className="rounded-xl"
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}
                disabled={submitting}
              >
                Batal
              </Button>
              <Button variant="clay" onClick={submit} disabled={submitting}>
                {submitting ? "Menyimpan…" : "Simpan"}
              </Button>
            </div>
          </Card>
        )}

        <Card variant="glass" className="overflow-hidden p-0">
          {items === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Belum ada User WPA. Klik <strong>Tambah WPA</strong> di atas.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((w) => (
                <li key={w.id}>
                  <Link
                    href={`/admin/user-wpa/${w.id}`}
                    className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-slate-50"
                  >
                    <div className="clay-navy flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white">
                      <IdCard className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{w.name}</p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {w.email ?? "— email belum diisi"}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-navy-50 px-2.5 py-0.5 font-mono text-xs font-medium text-navy-700 ring-1 ring-inset ring-navy-200">
                      {w.licenseNumber ?? "—"}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

AdminUserWpaPage.getLayout = withDashboardLayout("User WPA");
