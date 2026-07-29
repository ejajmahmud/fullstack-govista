import { useState } from "react";
import { useRouter } from "next/router";
import type { GetServerSideProps } from "next";
import { signOut } from "next-auth/react";
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { Db } from "@/lib/db/client";
import { User } from "@/lib/db/models";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StepProgress } from "@/components/onboarding/StepProgress";
import { FileDropzone } from "@/components/onboarding/FileDropzone";
import { Card } from "@/components/ui/card";
import { Reveal } from "@/components/ui/Reveal";
import { MarketLine } from "@/components/brand/MarketLine";
import { PageTitle } from "@/components/PageTitle";

const STEPS = [
  { key: "profile", label: "Profil" },
  { key: "ktp", label: "KTP" },
  { key: "selfie", label: "Selfie" },
  { key: "review", label: "Review" },
] as const;

const INCOME_RANGES = [
  "< Rp 5 juta",
  "Rp 5 – 10 juta",
  "Rp 10 – 25 juta",
  "Rp 25 – 50 juta",
  "Rp 50 – 100 juta",
  "> Rp 100 juta",
];

const PROVINCES = [
  "Aceh",
  "Sumatera Utara",
  "Sumatera Barat",
  "Riau",
  "Kepulauan Riau",
  "Jambi",
  "Sumatera Selatan",
  "Kepulauan Bangka Belitung",
  "Bengkulu",
  "Lampung",
  "DKI Jakarta",
  "Banten",
  "Jawa Barat",
  "Jawa Tengah",
  "DI Yogyakarta",
  "Jawa Timur",
  "Bali",
  "Nusa Tenggara Barat",
  "Nusa Tenggara Timur",
  "Kalimantan Barat",
  "Kalimantan Tengah",
  "Kalimantan Selatan",
  "Kalimantan Timur",
  "Kalimantan Utara",
  "Sulawesi Utara",
  "Gorontalo",
  "Sulawesi Tengah",
  "Sulawesi Barat",
  "Sulawesi Selatan",
  "Sulawesi Tenggara",
  "Maluku",
  "Maluku Utara",
  "Papua",
  "Papua Barat",
  "Papua Selatan",
  "Papua Tengah",
  "Papua Pegunungan",
  "Papua Barat Daya",
];

type Props = {
  name: string;
  rejected: boolean;
  rejectionReason: string | null;
  prefill: {
    dateOfBirth: string;
    address: {
      line1: string;
      line2: string;
      city: string;
      province: string;
      postalCode: string;
    };
    occupation: string;
    employerName: string;
    incomeRange: string;
    npwp: string;
  };
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await requireLiveStatus(ctx, "onboarding");
  if ("redirect" in result) return result;

  await Db.connect();
  const user = await User.findById(result.user.id).lean();

  return {
    props: {
      name: result.user.name,
      rejected: result.user.status === "kyc_rejected",
      rejectionReason: user?.kycRejectionReason ?? null,
      prefill: {
        dateOfBirth: user?.dateOfBirth ? new Date(user.dateOfBirth).toISOString().slice(0, 10) : "",
        address: {
          line1: user?.address?.line1 ?? "",
          line2: user?.address?.line2 ?? "",
          city: user?.address?.city ?? "",
          province: user?.address?.province ?? "",
          postalCode: user?.address?.postalCode ?? "",
        },
        occupation: user?.occupation ?? "",
        employerName: user?.employerName ?? "",
        incomeRange: user?.incomeRange ?? "",
        npwp: user?.npwp ?? "",
      },
    },
  };
};

export default function OnboardingPage(props: Props) {
  const router = useRouter();
  const [stepIdx, setStepIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [profile, setProfile] = useState(props.prefill);
  const [ktpFile, setKtpFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);

  const setAddress = <K extends keyof typeof profile.address>(k: K, v: string) =>
    setProfile((s) => ({ ...s, address: { ...s.address, [k]: v } }));

  const validateProfile = (): string | null => {
    if (!profile.dateOfBirth) return "Tanggal lahir wajib diisi";
    const dob = new Date(profile.dateOfBirth);
    const ageYears = (Date.now() - dob.getTime()) / (365.25 * 24 * 3600 * 1000);
    if (ageYears < 17) return "Usia minimal 17 tahun";
    if (ageYears > 100) return "Tanggal lahir tidak valid";
    if (!profile.address.line1.trim()) return "Alamat baris 1 wajib";
    if (!profile.address.city.trim()) return "Kota wajib";
    if (!profile.address.province) return "Provinsi wajib";
    if (!profile.address.postalCode.trim()) return "Kode pos wajib";
    if (!profile.occupation.trim()) return "Pekerjaan wajib";
    if (!profile.incomeRange) return "Range pendapatan wajib";
    if (profile.npwp && !/^\d{15,16}$/.test(profile.npwp)) {
      return "NPWP harus 15 atau 16 digit angka";
    }
    return null;
  };

  const goNext = () => {
    setError(null);
    if (stepIdx === 0) {
      const err = validateProfile();
      if (err) {
        setError(err);
        return;
      }
    }
    if (stepIdx === 1 && !ktpFile) {
      setError("KTP wajib diunggah");
      return;
    }
    if (stepIdx === 2 && !selfieFile) {
      setError("Selfie wajib diunggah");
      return;
    }
    setStepIdx((i) => Math.min(i + 1, STEPS.length - 1));
  };

  const goBack = () => {
    setError(null);
    setStepIdx((i) => Math.max(i - 1, 0));
  };

  const handleSubmit = async () => {
    setError(null);
    if (!ktpFile || !selfieFile) {
      setError("KTP dan selfie wajib diunggah");
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      const profilePayload = {
        ...profile,
        npwp: profile.npwp || undefined,
        employerName: profile.employerName || undefined,
        address: {
          ...profile.address,
          line2: profile.address.line2 || undefined,
        },
      };
      fd.append("profile", JSON.stringify(profilePayload));
      fd.append("ktp", ktpFile);
      fd.append("selfie", selfieFile);

      const res = await fetch("/api/kyc/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Submit gagal");
        return;
      }
      router.push(json.data.redirect);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <PageTitle title="Onboarding KYC" />
    <div className="min-h-screen bg-gradient-to-b from-navy-50 to-white">
      <header className="border-b border-navy-100/60 bg-white/80 backdrop-blur-md">
        <div className="container flex h-16 items-center justify-between">
          <Logo />
          <Button variant="ghost" size="sm" onClick={() => signOut({ callbackUrl: "/" })}>
            Keluar
          </Button>
        </div>
      </header>

      <main className="container max-w-3xl py-8">
        <Reveal>
          <div className="clay relative overflow-hidden p-7 sm:p-8">
            <MarketLine
              variant="light"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full opacity-60"
            />
            <p className="eyebrow text-accent2-600">Verifikasi Akun</p>
            <h1 className="mt-2 text-display-sm text-navy-900">Onboarding KYC</h1>
            <p className="mt-1 text-sm text-slate-500">
              Halo {props.name || "klien"}. Lengkapi profil dan unggah dokumen untuk verifikasi.
            </p>
          </div>
        </Reveal>

        {props.rejected && (
          <div className="mt-4 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
            <p className="font-medium">KYC sebelumnya ditolak.</p>
            {props.rejectionReason && <p className="mt-1">Alasan: {props.rejectionReason}</p>}
            <p className="mt-1">Silakan perbaiki data dan unggah ulang.</p>
          </div>
        )}

        <Reveal index={1}>
        <Card variant="glass" className="mt-8 p-6">
          <StepProgress steps={STEPS as unknown as { key: string; label: string }[]} currentIndex={stepIdx} />

          <div className="mt-8">
            {stepIdx === 0 && (
              <ProfileStep profile={profile} setProfile={setProfile} setAddress={setAddress} />
            )}

            {stepIdx === 1 && (
              <div className="space-y-3">
                <p className="eyebrow text-accent2-600">Langkah 2 · Dokumen</p>
                <h2 className="text-lg font-semibold text-navy-900">Unggah KTP</h2>
                <p className="text-sm text-slate-500">
                  Foto/scan KTP yang masih berlaku. Pastikan seluruh teks terbaca jelas dan tidak terpotong.
                </p>
                <FileDropzone
                  accept="image/jpeg,image/png,application/pdf"
                  maxBytes={5 * 1024 * 1024}
                  file={ktpFile}
                  onChange={setKtpFile}
                  hint="JPG, PNG, atau PDF · maks 5 MB"
                />
              </div>
            )}

            {stepIdx === 2 && (
              <div className="space-y-3">
                <p className="eyebrow text-accent2-600">Langkah 3 · Dokumen</p>
                <h2 className="text-lg font-semibold text-navy-900">Selfie dengan KTP</h2>
                <p className="text-sm text-slate-500">
                  Foto wajah Anda sambil memegang KTP di samping pipi. Pencahayaan terang, wajah dan KTP terlihat jelas.
                </p>
                <FileDropzone
                  accept="image/jpeg,image/png"
                  maxBytes={5 * 1024 * 1024}
                  file={selfieFile}
                  onChange={setSelfieFile}
                  hint="JPG atau PNG · maks 5 MB"
                />
              </div>
            )}

            {stepIdx === 3 && (
              <ReviewStep profile={profile} ktpFile={ktpFile} selfieFile={selfieFile} />
            )}
          </div>

          {error && (
            <div className="mt-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
          )}

          <div className="mt-8 flex items-center justify-between">
            <Button type="button" variant="outline" className="rounded-xl" onClick={goBack} disabled={stepIdx === 0 || submitting}>
              Kembali
            </Button>
            {stepIdx < STEPS.length - 1 ? (
              <Button type="button" variant="clay" onClick={goNext}>
                Lanjut
              </Button>
            ) : (
              <Button type="button" variant="clay" onClick={handleSubmit} disabled={submitting}>
                {submitting ? "Mengirim…" : "Kirim untuk review"}
              </Button>
            )}
          </div>
        </Card>
        </Reveal>
      </main>
    </div>
    </>
  );
}

type ProfileState = Props["prefill"];

function ProfileStep({
  profile,
  setProfile,
  setAddress,
}: {
  profile: ProfileState;
  setProfile: React.Dispatch<React.SetStateAction<ProfileState>>;
  setAddress: <K extends keyof ProfileState["address"]>(k: K, v: string) => void;
}) {
  const setField = <K extends keyof ProfileState>(k: K, v: ProfileState[K]) =>
    setProfile((s) => ({ ...s, [k]: v }));

  return (
    <div className="space-y-5">
      <p className="eyebrow text-accent2-600">Langkah 1 · Identitas</p>
      <h2 className="text-lg font-semibold text-navy-900">Profil pribadi</h2>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="dob">Tanggal lahir</Label>
          <Input
            id="dob"
            type="date"
            value={profile.dateOfBirth}
            onChange={(e) => setField("dateOfBirth", e.target.value)}
            max={new Date().toISOString().slice(0, 10)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="npwp">NPWP (opsional)</Label>
          <Input
            id="npwp"
            inputMode="numeric"
            placeholder="15–16 digit"
            value={profile.npwp}
            onChange={(e) => setField("npwp", e.target.value.replace(/\D/g, ""))}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="line1">Alamat (baris 1)</Label>
        <Input
          id="line1"
          value={profile.address.line1}
          onChange={(e) => setAddress("line1", e.target.value)}
          placeholder="Jl. ..."
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="line2">Alamat (baris 2, opsional)</Label>
        <Input
          id="line2"
          value={profile.address.line2}
          onChange={(e) => setAddress("line2", e.target.value)}
          placeholder="RT/RW, kelurahan, kecamatan"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="city">Kota</Label>
          <Input id="city" value={profile.address.city} onChange={(e) => setAddress("city", e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="province">Provinsi</Label>
          <select
            id="province"
            value={profile.address.province}
            onChange={(e) => setAddress("province", e.target.value)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
            onChange={(e) => setAddress("postalCode", e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="occupation">Pekerjaan</Label>
          <Input
            id="occupation"
            value={profile.occupation}
            onChange={(e) => setField("occupation", e.target.value)}
            placeholder="Karyawan swasta, wiraswasta, dll."
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="employer">Tempat kerja (opsional)</Label>
          <Input
            id="employer"
            value={profile.employerName}
            onChange={(e) => setField("employerName", e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="income">Range pendapatan bulanan</Label>
        <select
          id="income"
          value={profile.incomeRange}
          onChange={(e) => setField("incomeRange", e.target.value)}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
  );
}

function ReviewStep({
  profile,
  ktpFile,
  selfieFile,
}: {
  profile: ProfileState;
  ktpFile: File | null;
  selfieFile: File | null;
}) {
  const Row = ({ label, value }: { label: string; value: React.ReactNode }) => (
    <div className="flex justify-between gap-4 border-b border-navy-100/70 py-2 last:border-0">
      <span className="text-sm text-slate-500">{label}</span>
      <span className="text-right text-sm font-medium text-navy-900">{value || "—"}</span>
    </div>
  );

  return (
    <div className="space-y-5">
      <p className="eyebrow text-accent2-600">Langkah 4 · Konfirmasi</p>
      <h2 className="text-lg font-semibold text-navy-900">Review &amp; submit</h2>
      <p className="text-sm text-slate-500">
        Periksa kembali data Anda. Setelah submit, data akan direview admin (1–2 hari kerja). Anda bisa
        menjelajah katalog, namun belum dapat membeli sebelum disetujui.
      </p>

      <div className="clay-sm p-5">
        <h3 className="eyebrow mb-2 text-navy-500">Profil</h3>
        <Row label="Tanggal lahir" value={profile.dateOfBirth} />
        <Row
          label="Alamat"
          value={[profile.address.line1, profile.address.line2, profile.address.city, profile.address.province, profile.address.postalCode]
            .filter(Boolean)
            .join(", ")}
        />
        <Row label="Pekerjaan" value={profile.occupation} />
        {profile.employerName && <Row label="Tempat kerja" value={profile.employerName} />}
        <Row label="Pendapatan" value={profile.incomeRange} />
        {profile.npwp && <Row label="NPWP" value={profile.npwp} />}
      </div>

      <div className="clay-sm p-5">
        <h3 className="eyebrow mb-2 text-navy-500">Dokumen</h3>
        <Row
          label="KTP"
          value={
            ktpFile ? `${ktpFile.name} · ${(ktpFile.size / 1024 / 1024).toFixed(2)} MB` : "Belum ada"
          }
        />
        <Row
          label="Selfie"
          value={
            selfieFile
              ? `${selfieFile.name} · ${(selfieFile.size / 1024 / 1024).toFixed(2)} MB`
              : "Belum ada"
          }
        />
      </div>
    </div>
  );
}
