import { useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { UserStatusMachine } from "@/lib/status/machine";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Banner } from "@/components/ui/banner";
import { Reveal } from "@/components/ui/Reveal";

export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (session?.user) {
    return {
      redirect: { destination: UserStatusMachine.nextRoute(session.user.status), permanent: false },
    };
  }
  return { props: {} };
};

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body?.error?.message ?? "Permintaan gagal. Coba lagi.");
        return;
      }
      setSubmitted(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout title="Lupa password">
      <div>
        <Reveal>
          <p className="eyebrow text-slate-400">Pemulihan</p>
          <h2 className="mt-3 text-display-sm text-navy-900">Lupa password?</h2>
          <p className="mt-2 text-sm text-slate-500">
            Masukkan email yang Anda gunakan untuk mendaftar. Kami akan kirim link reset password.
          </p>
        </Reveal>

        {submitted ? (
          <Reveal index={1}>
            <Banner tone="success">
              <p className="font-medium">Permintaan diterima.</p>
              <p className="mt-1">
                Jika email Anda terdaftar dan akun aktif, link reset password akan dikirim ke email
                dan WhatsApp dalam beberapa menit. Cek folder spam kalau tidak terlihat.
              </p>
              <p className="mt-2 text-xs text-emerald-700">Link berlaku 60 menit.</p>
            </Banner>
            <div className="mt-4">
              <Button asChild variant="outline" className="rounded-xl">
                <Link href="/login">Kembali ke login</Link>
              </Button>
            </div>
          </Reveal>
        ) : (
          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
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

            {error && <Banner tone="danger">{error}</Banner>}

            <Reveal index={2} className="space-y-3">
              <Button type="submit" variant="clay" className="w-full" disabled={loading}>
                {loading ? "Mengirim…" : "Kirim link reset"}
              </Button>

              <p className="text-center text-sm text-slate-500">
                Ingat password?{" "}
                <Link href="/login" className="font-medium text-accent2-700 hover:underline">
                  Masuk
                </Link>
              </p>
            </Reveal>
          </form>
        )}
      </div>
    </AuthSplitLayout>
  );
}
