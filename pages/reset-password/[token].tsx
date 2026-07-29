import { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Banner } from "@/components/ui/banner";
import { Reveal } from "@/components/ui/Reveal";
import { Db } from "@/lib/db/client";
import { PasswordResetService } from "@/lib/services/PasswordResetService";

type Props =
  | { ok: true; token: string }
  | { ok: false; code: string; message: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const token = String(ctx.params?.token ?? "");
  if (!token) {
    return { props: { ok: false, code: "INVALID_TOKEN", message: "Link reset tidak valid" } };
  }
  await Db.connect();
  try {
    await PasswordResetService.validate(token);
    return { props: { ok: true, token } };
  } catch (err) {
    const code = (err as Error).message;
    const map: Record<string, string> = {
      INVALID_TOKEN: "Link reset tidak valid",
      TOKEN_ALREADY_USED: "Link reset sudah digunakan",
      TOKEN_EXPIRED: "Link reset sudah kadaluarsa",
      USER_NOT_FOUND: "Pengguna tidak ditemukan",
      USER_NOT_ELIGIBLE: "Akun tidak memenuhi syarat untuk reset password",
    };
    return { props: { ok: false, code, message: map[code] ?? "Validasi link gagal" } };
  }
};

export default function ResetPasswordPage(props: Props) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!props.ok) {
    return (
      <AuthSplitLayout title="Reset password">
        <div>
          <Reveal>
            <p className="eyebrow text-slate-400">Reset password</p>
            <h2 className="mt-3 text-display-sm text-navy-900">Link tidak valid</h2>
            <Banner tone="danger">{props.message}</Banner>
            {(props.code === "TOKEN_EXPIRED" || props.code === "TOKEN_ALREADY_USED") && (
              <p className="mt-3 text-sm text-slate-500">
                Anda dapat meminta link baru lewat halaman lupa password.
              </p>
            )}
            <div className="mt-6 flex gap-3">
              <Button asChild variant="clay">
                <Link href="/forgot-password">Minta link baru</Link>
              </Button>
              <Button asChild variant="outline" className="rounded-xl">
                <Link href="/login">Ke halaman login</Link>
              </Button>
            </div>
          </Reveal>
        </div>
      </AuthSplitLayout>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("Konfirmasi password tidak cocok.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/password-reset/consume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: props.token, newPassword: password }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.error?.message ?? "Reset password gagal.");
        return;
      }
      router.push("/login?reset=1");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout title="Reset password">
      <div>
        <Reveal>
          <p className="eyebrow text-slate-400">Reset password</p>
          <h2 className="mt-3 text-display-sm text-navy-900">Atur password baru</h2>
          <p className="mt-2 text-sm text-slate-500">
            Minimal 8 karakter, mengandung huruf dan angka.
          </p>
        </Reveal>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <Reveal index={1} className="space-y-1.5">
            <Label htmlFor="password">Password baru</Label>
            <Input
              id="password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </Reveal>
          <Reveal index={2} className="space-y-1.5">
            <Label htmlFor="confirm">Konfirmasi password</Label>
            <Input
              id="confirm"
              type="password"
              required
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
            />
          </Reveal>

          {error && <Banner tone="danger">{error}</Banner>}

          <Reveal index={3}>
            <Button type="submit" variant="clay" className="w-full" disabled={loading}>
              {loading ? "Menyimpan…" : "Simpan password baru"}
            </Button>
          </Reveal>
        </form>
      </div>
    </AuthSplitLayout>
  );
}
