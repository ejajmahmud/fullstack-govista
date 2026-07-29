import { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { Db } from "@/lib/db/client";
import { UserWpaService, type ManagedProduct } from "@/lib/services/UserWpaService";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Boxes, IdCard, Pencil, Save, X } from "lucide-react";
import toast from "react-hot-toast";
import { cn, formatIDR } from "@/lib/utils";

type Props = {
  email: string;
  name: string;
  wpa: {
    id: string;
    name: string;
    email: string | null;
    licenseNumber: string;
    address: string | null;
    createdAt: string;
    updatedAt: string;
  };
  managed: ManagedProduct[];
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "system.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  const id = ctx.params?.id;
  if (typeof id !== "string") return { notFound: true };

  await Db.connect();
  const wpa = await UserWpaService.getById(id);
  if (!wpa) return { notFound: true };
  const managed = await UserWpaService.listManagedProducts(wpa._id);

  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
      wpa: {
        id: String(wpa._id),
        name: wpa.name,
        email: wpa.email ?? null,
        licenseNumber: wpa.licenseNumber ?? "",
        address: wpa.address ?? null,
        createdAt: wpa.createdAt.toISOString(),
        updatedAt: wpa.updatedAt.toISOString(),
      },
      managed,
    },
  };
};

export default function AdminUserWpaDetailPage(props: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState(props.wpa.name);
  const [email, setEmail] = useState(props.wpa.email ?? "");
  const [licenseNumber, setLicenseNumber] = useState(props.wpa.licenseNumber);
  const [address, setAddress] = useState(props.wpa.address ?? "");
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    if (!name.trim()) {
      setError("Nama wajib");
      return;
    }
    if (!licenseNumber.trim()) {
      setError("Nomor Izin WPA wajib");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/user-wpa/${props.wpa.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim() || undefined,
          licenseNumber: licenseNumber.trim(),
          address: address.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Gagal menyimpan");
        return;
      }
      toast.success("Tersimpan");
      setEditing(false);
      router.replace(router.asPath);
    } finally {
      setSubmitting(false);
    }
  };

  const cancelEdit = () => {
    setName(props.wpa.name);
    setEmail(props.wpa.email ?? "");
    setLicenseNumber(props.wpa.licenseNumber);
    setAddress(props.wpa.address ?? "");
    setError(null);
    setEditing(false);
  };

  return (
    <>
      <div className="mx-auto max-w-4xl space-y-6">
        <Link
          href="/admin/user-wpa"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke daftar
        </Link>

        <Card variant="glass" className="rounded-2xl p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="clay-navy flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white">
                <IdCard className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                {editing ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="name">
                        Nama <span className="text-rose-600">*</span>
                      </Label>
                      <Input
                        id="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="license">
                        Nomor Izin WPA <span className="text-rose-600">*</span>
                      </Label>
                      <Input
                        id="license"
                        value={licenseNumber}
                        onChange={(e) => setLicenseNumber(e.target.value)}
                        placeholder="contoh: WPA-12345"
                        maxLength={64}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="email">Email (opsional)</Label>
                      <Input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-3 space-y-1.5">
                      <Label htmlFor="address">Alamat (opsional)</Label>
                      <Textarea
                        id="address"
                        rows={2}
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Alamat WPA — dipakai di Pihak I perjanjian. Kosongkan untuk pakai alamat Vistamaju HQ."
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                      {props.wpa.name}
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      {props.wpa.email ?? "— email belum diisi"} · Izin WPA{" "}
                      <span className="font-mono text-navy-700">{props.wpa.licenseNumber}</span>
                    </p>
                    {props.wpa.address && (
                      <p className="mt-1 text-xs text-slate-500">
                        Alamat: {props.wpa.address}
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
            {!editing && (
              <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setEditing(true)}>
                <Pencil className="mr-1 h-4 w-4" /> Edit
              </Button>
            )}
          </div>
          {editing && (
            <>
              {error && (
                <div className="mt-3 rounded-md bg-destructive/10 p-2.5 text-sm text-destructive">
                  {error}
                </div>
              )}
              <div className="mt-4 flex justify-end gap-2">
                <Button variant="outline" className="rounded-xl" onClick={cancelEdit} disabled={submitting}>
                  <X className="mr-1 h-4 w-4" /> Batal
                </Button>
                <Button variant="clay" onClick={save} disabled={submitting}>
                  <Save className="mr-1 h-4 w-4" /> {submitting ? "Menyimpan…" : "Simpan"}
                </Button>
              </div>
            </>
          )}
        </Card>

        <Card variant="glass" className="overflow-hidden p-0">
          <div className="border-b border-slate-100 px-5 py-4">
            <h3 className="text-base font-semibold text-slate-900">
              Produk yang dimonitor ({props.managed.length})
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Produk dengan WPA ini sebagai Penanggung Jawab.
            </p>
          </div>
          {props.managed.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Belum ada produk yang ditugaskan ke WPA ini.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {props.managed.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/admin/products/${p.id}`}
                    className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-slate-50"
                  >
                    <div className="clay-navy flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white">
                      <Boxes className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{p.name}</p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {p.type} · {p.durationDays} hari · {formatIDR(p.price)} ·{" "}
                        <span className="font-mono">{p.nomenclature}</span>
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                        p.isActive
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                          : "bg-slate-50 text-slate-500 ring-slate-200"
                      )}
                    >
                      {p.isActive ? "Aktif" : "Nonaktif"}
                    </span>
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

AdminUserWpaDetailPage.getLayout = withDashboardLayout("Detail WPA");
