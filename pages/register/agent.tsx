import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { Eye, EyeOff } from "lucide-react";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { UserStatusMachine } from "@/lib/status/machine";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Banner } from "@/components/ui/banner";
import { Reveal } from "@/components/ui/Reveal";

type AgreementDoc = { version: string; title: string; body: string };
type ActiveAgreements = { tos: AgreementDoc; privacy: AgreementDoc };

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (session?.user) {
    const destination =
      session.user.role === "user"
        ? UserStatusMachine.nextRoute(session.user.status)
        : PermissionMatrix.landingRoute(session.user.role);
    return { redirect: { destination, permanent: false } };
  }
  return { props: {} };
};

export default function RegisterAgentPage() {
  const router = useRouter();
  const [agreements, setAgreements] = useState<ActiveAgreements | null>(null);
  const [agreementLoading, setAgreementLoading] = useState(true);
  const [openModal, setOpenModal] = useState<"tos" | "privacy" | null>(null);

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    passwordConfirm: "",
    referralCode: "",
    agreed: false,
  });
  const refFromUrl =
    typeof router.query.ref === "string" ? router.query.ref.trim().toUpperCase() : null;
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);
  const [refCheck, setRefCheck] = useState<{
    state: "idle" | "checking" | "valid" | "invalid";
    ownerName: string | null;
  }>({ state: "idle", ownerName: null });

  useEffect(() => {
    if (refFromUrl) {
      setForm((s) => (s.referralCode ? s : { ...s, referralCode: refFromUrl }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refFromUrl]);

  useEffect(() => {
    fetch("/api/agreements/active")
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) setAgreements(j.data as ActiveAgreements);
      })
      .finally(() => setAgreementLoading(false));
  }, []);

  useEffect(() => {
    const code = form.referralCode.trim().toUpperCase();
    if (code.length < 4) {
      setRefCheck({ state: "idle", ownerName: null });
      return;
    }
    let cancelled = false;
    setRefCheck({ state: "checking", ownerName: null });
    const t = setTimeout(() => {
      fetch(`/api/referral/validate?code=${encodeURIComponent(code)}&kind=head_coordinator`)
        .then((r) => r.json())
        .then((j) => {
          if (cancelled) return;
          if (j.ok && j.data.valid) {
            setRefCheck({ state: "valid", ownerName: j.data.ownerName as string });
          } else {
            setRefCheck({ state: "invalid", ownerName: null });
          }
        })
        .catch(() => {
          if (!cancelled) setRefCheck({ state: "invalid", ownerName: null });
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [form.referralCode]);

  const setField = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((s) => ({ ...s, [k]: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedRef = form.referralCode.trim().toUpperCase();
    if (form.password !== form.passwordConfirm) {
      setError("Konfirmasi password tidak cocok");
      return;
    }
    if (!trimmedRef) {
      setError("Kode referral koordinator wajib diisi");
      return;
    }
    if (!form.agreed) {
      setError("Anda harus menyetujui Syarat & Ketentuan dan Kebijakan Privasi");
      return;
    }
    if (!agreements) {
      setError("Belum bisa daftar — dokumen S&K / Kebijakan Privasi belum tersedia");
      return;
    }

    setLoading(true);
    try {
      const compositeVersion = `tos:${agreements.tos.version}|privacy:${agreements.privacy.version}`;
      const res = await fetch("/api/register/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.email,
          password: form.password,
          fullName: form.fullName,
          phone: form.phone,
          agreementVersion: compositeVersion,
          referralCode: trimmedRef,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        if (json.error?.code === "REFERRAL_INVALID") {
          setRefCheck({ state: "invalid", ownerName: null });
          setError("Kode referral koordinator tidak valid atau tidak aktif. Minta kode terbaru dari koordinator Anda.");
          return;
        }
        const details = json.error?.details as
          | { fieldErrors?: Record<string, string[]>; formErrors?: string[] }
          | undefined;
        const fieldErrors = details?.fieldErrors;
        if (json.error?.code === "VALIDATION_ERROR" && fieldErrors) {
          const fieldLabels: Record<string, string> = {
            email: "Email",
            password: "Password",
            fullName: "Nama lengkap",
            phone: "No. handphone",
            agreementVersion: "Syarat & Ketentuan / Kebijakan Privasi",
            referralCode: "Kode referral koordinator",
          };
          const lines = Object.entries(fieldErrors)
            .filter(([, msgs]) => Array.isArray(msgs) && msgs.length > 0)
            .map(([field, msgs]) => `${fieldLabels[field] ?? field}: ${(msgs as string[]).join("; ")}`);
          setError(lines.length ? lines.join(" • ") : (json.error?.message ?? "Pendaftaran gagal"));
        } else {
          setError(json.error?.message ?? "Pendaftaran gagal");
        }
        return;
      }
      router.push(json.data.redirect);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout title="Daftar agent">
      <div>
        <Reveal>
          <p className="eyebrow text-slate-400">Daftar Agent</p>
          <h2 className="mt-3 text-display-sm text-navy-900">Bergabung sebagai agent</h2>
          <p className="mt-2 text-sm text-slate-500">
            Daftarkan diri Anda dengan kode referral dari koordinator Anda. Sudah punya akun?{" "}
            <Link href="/login" className="font-medium text-accent2-700 hover:underline">Masuk</Link>
          </p>
        </Reveal>
        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <Reveal index={1} className="space-y-1.5">
            <Label htmlFor="fullName">Nama lengkap</Label>
            <Input id="fullName" required value={form.fullName} onChange={(e) => setField("fullName", e.target.value)} autoComplete="name" />
          </Reveal>
          <Reveal index={2} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required value={form.email} onChange={(e) => setField("email", e.target.value)} autoComplete="email" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">No. handphone</Label>
              <Input id="phone" type="tel" required placeholder="08xxxxxxxxxx" value={form.phone} onChange={(e) => setField("phone", e.target.value)} autoComplete="tel" />
            </div>
          </Reveal>
          <Reveal index={3} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setField("password", e.target.value)}
                  autoComplete="new-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  tabIndex={-1}
                  aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-accent2-500"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="passwordConfirm">Konfirmasi password</Label>
              <div className="relative">
                <Input
                  id="passwordConfirm"
                  type={showPasswordConfirm ? "text" : "password"}
                  required
                  value={form.passwordConfirm}
                  onChange={(e) => setField("passwordConfirm", e.target.value)}
                  autoComplete="new-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPasswordConfirm((v) => !v)}
                  tabIndex={-1}
                  aria-label={showPasswordConfirm ? "Sembunyikan password" : "Lihat password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-accent2-500"
                >
                  {showPasswordConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </Reveal>
          <p className="text-xs text-slate-500">Password minimal 8 karakter, ada huruf dan angka.</p>

          <Reveal index={4} className="space-y-1.5">
            <Label htmlFor="referralCode">Kode referral koordinator</Label>
            <Input
              id="referralCode"
              required
              value={form.referralCode}
              onChange={(e) => setField("referralCode", e.target.value.toUpperCase())}
              placeholder="Masukkan kode dari koordinator Anda"
              className="font-mono uppercase"
              maxLength={16}
            />
            {refCheck.state === "checking" && (
              <p className="text-xs text-slate-500">Memeriksa kode…</p>
            )}
            {refCheck.state === "valid" && (
              <p className="text-xs font-medium text-emerald-700">
                Anda akan terdaftar di bawah koordinator: {refCheck.ownerName}
              </p>
            )}
            {refCheck.state === "invalid" && (
              <p className="text-xs text-red-600">Kode referral tidak valid atau tidak aktif.</p>
            )}
            {refFromUrl && form.referralCode === refFromUrl && refCheck.state === "idle" && (
              <p className="text-xs text-slate-500">Otomatis terisi dari undangan koordinator.</p>
            )}
          </Reveal>

          {agreementLoading ? (
            <Skeleton className="h-10 w-full" />
          ) : (
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                className="mt-0.5 accent-accent2-600"
                checked={form.agreed}
                onChange={(e) => setField("agreed", e.target.checked)}
              />
              <span>
                Saya telah membaca dan setuju pada{" "}
                <button
                  type="button"
                  className="font-medium text-accent2-700 hover:underline"
                  onClick={() => setOpenModal("tos")}
                  disabled={!agreements}
                >
                  Syarat &amp; Ketentuan
                </button>{" "}
                serta{" "}
                <button
                  type="button"
                  className="font-medium text-accent2-700 hover:underline"
                  onClick={() => setOpenModal("privacy")}
                  disabled={!agreements}
                >
                  Kebijakan Privasi GoVista
                </button>
                .
              </span>
            </label>
          )}

          {error && <Banner tone="danger">{error}</Banner>}

          <Button type="submit" variant="clay" className="w-full" disabled={loading || !agreements}>
            {loading ? "Mendaftar…" : "Daftar sebagai agent"}
          </Button>

          <p className="text-center text-xs text-slate-400">
            Setelah mendaftar, aktifkan akun lewat link yang kami kirim ke email Anda.
          </p>
        </form>
      </div>

      {openModal && agreements && (
        <AgreementModal
          doc={openModal === "tos" ? agreements.tos : agreements.privacy}
          onClose={() => setOpenModal(null)}
        />
      )}
    </AuthSplitLayout>
  );
}

function AgreementModal({ doc, onClose }: { doc: AgreementDoc; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="clay max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-3xl bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-navy-100 p-4">
          <h2 className="font-semibold text-navy-900">{doc.title}</h2>
          <Button variant="ghost" size="sm" className="rounded-xl" onClick={onClose}>
            Tutup
          </Button>
        </div>
        <div className="max-h-[65vh] overflow-y-auto whitespace-pre-wrap p-6 text-sm leading-relaxed text-slate-700">
          {doc.body}
        </div>
      </div>
    </div>
  );
}
