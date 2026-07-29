import { useState } from "react";
import { useRouter } from "next/router";
import { signIn } from "next-auth/react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { UserStatusMachine } from "@/lib/status/machine";
import { PermissionMatrix } from "@/lib/auth/permissions";
import type { UserRole } from "@/lib/db/types";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Banner } from "@/components/ui/banner";
import { Reveal } from "@/components/ui/Reveal";
import { MarketLine } from "@/components/brand/MarketLine";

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

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const res = await signIn("credentials", { email, password, redirect: false });
    setLoading(false);

    if (res?.error) {
      const map: Record<string, string> = {
        ACCOUNT_PENDING_ACTIVATION: "Akun belum aktif. Cek email aktivasi.",
        ACCOUNT_SUSPENDED: "Akun ditangguhkan. Hubungi support.",
        CredentialsSignin: "Email atau password salah.",
      };
      setError(map[res.error] ?? "Gagal masuk. Coba lagi.");
      return;
    }

    if (res?.ok) {
      try {
        const sessionRes = await fetch("/api/auth/session");
        const session = (await sessionRes.json()) as {
          user?: { role?: UserRole };
        };
        router.push(PermissionMatrix.landingRoute(session?.user?.role ?? "user"));
      } catch {
        router.push("/dashboard");
      }
    }
  };

  return (
    <AuthSplitLayout title="Masuk">
      <div>
        <Reveal>
          <p className="eyebrow text-slate-400">Masuk</p>
          <h2 className="mt-3 text-display-sm text-navy-900">
            Selamat datang kembali.
          </h2>
          <div className="relative mt-4 h-7 w-44 overflow-hidden" aria-hidden>
            <MarketLine className="h-full w-full" variant="navy" />
          </div>
          <p className="mt-4 text-sm text-slate-500">
            Belum punya akun?{" "}
            <Link href="/register" className="font-medium text-accent2-700 hover:underline">
              Daftar di sini
            </Link>
          </p>
        </Reveal>

        {router.query.registered === "1" && (
          <Banner tone="info">
            Pendaftaran berhasil. Silakan login untuk melanjutkan kuesioner.
          </Banner>
        )}
        {router.query.check_email === "1" && (
          <Banner tone="info">
            Cek email Anda untuk link aktivasi. Setelah klik link, Anda dapat masuk.
          </Banner>
        )}
        {router.query.activated === "1" && (
          <Banner tone="success">
            Akun Anda sudah aktif. Silakan masuk untuk lanjut ke onboarding.
          </Banner>
        )}
        {router.query.reset === "1" && (
          <Banner tone="success">
            Password berhasil diubah. Silakan masuk dengan password baru Anda.
          </Banner>
        )}

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <Reveal index={1} className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="nama@email.com"
            />
          </Reveal>
          <Reveal index={2} className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-accent2-700 hover:underline"
              >
                Lupa password?
              </Link>
            </div>
            <Input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </Reveal>

          {error && <Banner tone="danger">{error}</Banner>}

          <Reveal index={3} className="space-y-3">
            <Button type="submit" variant="clay" size="lg" className="w-full" disabled={loading}>
              {loading ? "Memproses…" : "Masuk"}
            </Button>

            <p className="text-center text-xs text-slate-400">
              Dengan masuk, Anda menyetujui Syarat Layanan &amp; Kebijakan Privasi govista.
            </p>
          </Reveal>
        </form>
      </div>
    </AuthSplitLayout>
  );
}
