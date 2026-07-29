import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { Db } from "@/lib/db/client";
import { User } from "@/lib/db/models";
import { UserStatusMachine } from "@/lib/status/machine";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Reveal } from "@/components/ui/Reveal";
import { cn } from "@/lib/utils";
import type { UserRole, UserStatus } from "@/lib/db/types";

const INCOME_RANGES = [
  "< Rp 5 juta",
  "Rp 5 – 10 juta",
  "Rp 10 – 25 juta",
  "Rp 25 – 50 juta",
  "Rp 50 – 100 juta",
  "> Rp 100 juta",
];

const PROVINCES = [
  "Aceh", "Sumatera Utara", "Sumatera Barat", "Riau", "Kepulauan Riau",
  "Jambi", "Sumatera Selatan", "Kepulauan Bangka Belitung", "Bengkulu", "Lampung",
  "DKI Jakarta", "Banten", "Jawa Barat", "Jawa Tengah", "DI Yogyakarta", "Jawa Timur",
  "Bali", "Nusa Tenggara Barat", "Nusa Tenggara Timur",
  "Kalimantan Barat", "Kalimantan Tengah", "Kalimantan Selatan", "Kalimantan Timur", "Kalimantan Utara",
  "Sulawesi Utara", "Gorontalo", "Sulawesi Tengah", "Sulawesi Barat", "Sulawesi Selatan", "Sulawesi Tenggara",
  "Maluku", "Maluku Utara",
  "Papua", "Papua Barat", "Papua Selatan", "Papua Tengah", "Papua Pegunungan", "Papua Barat Daya",
];

type Profile = {
  email: string;
  fullName: string;
  phone: string;
  role: UserRole;
  status: UserStatus;
  dateOfBirth: string | null;
  address: { line1: string; line2: string; city: string; province: string; postalCode: string };
  occupation: string;
  employerName: string;
  incomeRange: string;
  npwp: string;
  riskCategory: "conservative" | "moderate" | "aggressive" | null;
  riskScore: number | null;
  lastLoginAt: string | null;
  createdAt: string;
};

type Props = { email: string; name: string; role: UserRole };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user?.id) return { redirect: { destination: "/login", permanent: false } };
  await Db.connect();
  const user = await User.findById(session.user.id).select("role status email fullName").lean();
  if (!user) return { redirect: { destination: "/login", permanent: false } };
  // Clients must have cleared the email/onboarding gate; staff roles always allowed
  // (they need this page to change their password).
  if (user.role === "user" && !UserStatusMachine.canAccess("dashboard.read", user.status as UserStatus)) {
    return {
      redirect: { destination: UserStatusMachine.nextRoute(user.status as UserStatus), permanent: false },
    };
  }
  return {
    props: { email: user.email, name: user.fullName, role: user.role as UserRole },
  };
};

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [pwForm, setPwForm] = useState({ current: "", next: "", confirm: "" });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => r.json())
      .then((j) => setProfile(j.ok ? j.data : null));
  }, []);

  const setProfileField = <K extends keyof Profile>(k: K, v: Profile[K]) =>
    setProfile((p) => (p ? { ...p, [k]: v } : p));

  const setAddressField = <K extends keyof Profile["address"]>(k: K, v: string) =>
    setProfile((p) => (p ? { ...p, address: { ...p.address, [k]: v } } : p));

  const saveProfile = async () => {
    if (!profile) return;
    setProfileMsg(null);
    setProfileSaving(true);
    try {
      const body: Record<string, unknown> = { phone: profile.phone };
      if (profile.role === "user") {
        body.address = profile.address;
        body.occupation = profile.occupation || undefined;
        body.employerName = profile.employerName || undefined;
        body.incomeRange = profile.incomeRange || undefined;
        body.npwp = profile.npwp || undefined;
      }
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!json.ok) {
        setProfileMsg({ kind: "err", text: json.error?.message ?? "Gagal menyimpan" });
        return;
      }
      setProfileMsg({ kind: "ok", text: "Profil tersimpan." });
    } finally {
      setProfileSaving(false);
    }
  };

  const changePassword = async () => {
    setPwMsg(null);
    if (pwForm.next !== pwForm.confirm) {
      setPwMsg({ kind: "err", text: "Konfirmasi password tidak cocok" });
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch("/api/profile/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: pwForm.current,
          newPassword: pwForm.next,
          newPasswordConfirm: pwForm.confirm,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setPwMsg({ kind: "err", text: json.error?.message ?? "Gagal mengubah password" });
        return;
      }
      setPwMsg({ kind: "ok", text: "Password berhasil diubah." });
      setPwForm({ current: "", next: "", confirm: "" });
    } finally {
      setPwSaving(false);
    }
  };

  const isClient = profile?.role === "user";

  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6">
        <Reveal>
          <div>
            <p className="eyebrow">Akun</p>
            <h2 className="mt-1 text-display-sm text-navy-900">Profil saya</h2>
            <p className="mt-2 text-sm text-slate-500">
              Kelola informasi akun dan password Anda.
            </p>
          </div>
        </Reveal>

        {profile === null ? (
          <Skeleton className="h-96 w-full" />
        ) : (
          <>
            <Reveal index={1} inView>
            <Card className="rounded-3xl p-6">
              <h3 className="text-base font-semibold text-navy-900">Identitas</h3>
              <p className="mt-1 text-xs text-slate-500">
                Field yang sudah diverifikasi KYC tidak dapat diubah. Hubungi support bila perlu.
              </p>
              <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                <ReadOnly label="Nama lengkap" value={profile.fullName} />
                <ReadOnly label="Email" value={profile.email} />
                {isClient && (
                  <>
                    <ReadOnly
                      label="Tanggal lahir"
                      value={
                        profile.dateOfBirth
                          ? new Date(profile.dateOfBirth).toLocaleDateString("id-ID", {
                              day: "2-digit",
                              month: "long",
                              year: "numeric",
                            })
                          : "—"
                      }
                    />
                    <ReadOnly
                      label="Profil risiko"
                      value={
                        profile.riskCategory
                          ? `${profile.riskCategory} (skor ${profile.riskScore})`
                          : "—"
                      }
                    />
                  </>
                )}
              </dl>
            </Card>
            </Reveal>

            <Reveal index={2} inView>
            <Card className="rounded-3xl p-6">
              <h3 className="text-base font-semibold text-navy-900">Kontak & alamat</h3>
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="phone">No. handphone</Label>
                    <Input
                      id="phone"
                      type="tel"
                      value={profile.phone}
                      onChange={(e) => setProfileField("phone", e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="npwp">NPWP (opsional)</Label>
                    <Input
                      id="npwp"
                      inputMode="numeric"
                      value={profile.npwp}
                      onChange={(e) =>
                        setProfileField("npwp", e.target.value.replace(/\D/g, ""))
                      }
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="line1">Alamat (baris 1)</Label>
                  <Input
                    id="line1"
                    value={profile.address.line1}
                    onChange={(e) => setAddressField("line1", e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="line2">Alamat (baris 2)</Label>
                  <Input
                    id="line2"
                    value={profile.address.line2}
                    onChange={(e) => setAddressField("line2", e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="city">Kota</Label>
                    <Input
                      id="city"
                      value={profile.address.city}
                      onChange={(e) => setAddressField("city", e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="province">Provinsi</Label>
                    <select
                      id="province"
                      value={profile.address.province}
                      onChange={(e) => setAddressField("province", e.target.value)}
                      className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="">— pilih —</option>
                      {PROVINCES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="postal">Kode pos</Label>
                    <Input
                      id="postal"
                      inputMode="numeric"
                      maxLength={10}
                      value={profile.address.postalCode}
                      onChange={(e) => setAddressField("postalCode", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </Card>
            </Reveal>

            {isClient && (
            <Reveal index={3} inView>
            <Card className="rounded-3xl p-6">
              <h3 className="text-base font-semibold text-navy-900">Pekerjaan & finansial</h3>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="occupation">Pekerjaan</Label>
                  <Input
                    id="occupation"
                    value={profile.occupation}
                    onChange={(e) => setProfileField("occupation", e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="employer">Tempat kerja (opsional)</Label>
                  <Input
                    id="employer"
                    value={profile.employerName}
                    onChange={(e) => setProfileField("employerName", e.target.value)}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="income">Range pendapatan bulanan</Label>
                  <select
                    id="income"
                    value={profile.incomeRange}
                    onChange={(e) => setProfileField("incomeRange", e.target.value)}
                    className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="">— pilih —</option>
                    {INCOME_RANGES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </Card>
            </Reveal>
            )}

            {profileMsg && (
              <Banner kind={profileMsg.kind}>{profileMsg.text}</Banner>
            )}

            <div className="flex justify-end">
              <Button variant="clay" onClick={saveProfile} disabled={profileSaving}>
                {profileSaving ? "Menyimpan…" : "Simpan profil"}
              </Button>
            </div>

            <Reveal index={4} inView>
            <Card className="rounded-3xl p-6">
              <h3 className="text-base font-semibold text-navy-900">Ubah password</h3>
              <p className="mt-1 text-xs text-slate-500">
                Min 8 karakter, harus mengandung huruf dan angka.
              </p>
              <div className="mt-4 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="current">Password saat ini</Label>
                  <Input
                    id="current"
                    type="password"
                    autoComplete="current-password"
                    value={pwForm.current}
                    onChange={(e) => setPwForm((s) => ({ ...s, current: e.target.value }))}
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="next">Password baru</Label>
                    <Input
                      id="next"
                      type="password"
                      autoComplete="new-password"
                      value={pwForm.next}
                      onChange={(e) => setPwForm((s) => ({ ...s, next: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="confirm">Konfirmasi</Label>
                    <Input
                      id="confirm"
                      type="password"
                      autoComplete="new-password"
                      value={pwForm.confirm}
                      onChange={(e) => setPwForm((s) => ({ ...s, confirm: e.target.value }))}
                    />
                  </div>
                </div>
                {pwMsg && <Banner kind={pwMsg.kind}>{pwMsg.text}</Banner>}
                <div className="flex justify-end">
                  <Button
                    onClick={changePassword}
                    disabled={pwSaving || !pwForm.current || !pwForm.next || !pwForm.confirm}
                    variant="outline"
                    className="rounded-xl"
                  >
                    {pwSaving ? "Memproses…" : "Ubah password"}
                  </Button>
                </div>
              </div>
            </Card>
            </Reveal>
          </>
        )}
      </div>
    </>
  );
}

ProfilePage.getLayout = withDashboardLayout("Profil saya");

function ReadOnly({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-slate-400">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-navy-900">{value || "—"}</dd>
    </div>
  );
}

function Banner({ kind, children }: { kind: "ok" | "err"; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "rounded-2xl p-3 text-sm",
        kind === "ok"
          ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border border-red-200 bg-red-50 text-red-700"
      )}
    >
      {children}
    </div>
  );
}
