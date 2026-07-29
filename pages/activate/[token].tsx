import type { GetServerSideProps } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/ui/Reveal";
import { MarketLine } from "@/components/brand/MarketLine";
import { PageTitle } from "@/components/PageTitle";
import { Db } from "@/lib/db/client";
import { ActivationService } from "@/lib/services/ActivationService";

type Props =
  | { ok: true }
  | { ok: false; code: string; message: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const token = String(ctx.params?.token ?? "");
  if (!token) {
    return { props: { ok: false, code: "INVALID_TOKEN", message: "Link aktivasi tidak valid" } };
  }
  await Db.connect();
  try {
    await ActivationService.consume(token);
    return { props: { ok: true } };
  } catch (err) {
    const code = (err as Error).message;
    const map: Record<string, string> = {
      INVALID_TOKEN: "Link aktivasi tidak valid",
      TOKEN_ALREADY_USED: "Link aktivasi sudah digunakan",
      TOKEN_EXPIRED: "Link aktivasi sudah kadaluarsa",
      USER_NOT_FOUND: "Pengguna tidak ditemukan",
    };
    return {
      props: { ok: false, code, message: map[code] ?? "Aktivasi gagal" },
    };
  }
};

export default function ActivatePage(props: Props) {
  return (
    <>
      <PageTitle title="Aktivasi akun" />
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-navy-50 to-white px-4">
      <Reveal className="w-full max-w-md">
        <div className="clay rounded-3xl bg-white p-8 text-center">
          <div className="mb-6 flex justify-center">
            <Logo size="lg" />
          </div>
          {props.ok ? (
            <>
              <p className="eyebrow text-slate-400">Aktivasi</p>
              <h1 className="mt-3 text-display-sm text-navy-900">Akun aktif!</h1>
              <div className="relative mx-auto mt-4 h-7 w-40 overflow-hidden" aria-hidden>
                <MarketLine className="h-full w-full" variant="navy" />
              </div>
              <p className="mt-4 text-sm text-slate-600">
                Akun Anda sudah aktif. Silakan masuk untuk melanjutkan onboarding (upload KTP & selfie).
              </p>
              <Button asChild variant="clay" className="mt-6">
                <Link href="/login?activated=1">Masuk sekarang</Link>
              </Button>
            </>
          ) : (
            <>
              <p className="eyebrow text-slate-400">Aktivasi</p>
              <h1 className="mt-3 text-display-sm text-rose-700">Aktivasi gagal</h1>
              <p className="mt-3 text-sm text-slate-600">{props.message}</p>
              {props.code === "TOKEN_EXPIRED" && (
                <p className="mt-3 text-sm text-slate-500">
                  Anda dapat meminta link baru lewat halaman login.
                </p>
              )}
              <Button asChild variant="outline" className="mt-6 rounded-xl">
                <Link href="/login">Ke halaman login</Link>
              </Button>
            </>
          )}
        </div>
      </Reveal>
    </div>
    </>
  );
}
