import { useState } from "react";
import { useRouter } from "next/router";
import type { GetServerSideProps } from "next";
import { Db } from "@/lib/db/client";
import { SimPrivyDoc } from "@/lib/db/models";
import { env } from "@/lib/env";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Check, Clock, X, AlertTriangle, FileSignature } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageTitle } from "@/components/PageTitle";
import { useConfirm } from "@/components/ui/confirm-dialog";

type Signer = {
  email: string;
  name: string;
  signedAt: string | null;
  isYou: boolean;
};

type Props = {
  docId: string;
  templateName: string;
  status: "sent" | "viewed" | "signed" | "expired" | "rejected";
  expiresAt: string;
  signers: Signer[];
  /** True if the request had a valid token matching an unsigned signer */
  canSign: boolean;
  /** Token for the matched signer (passed back to sign API) */
  myToken: string | null;
  /** Payment URL when this doc is linked to a Purchase and signing is complete */
  paymentUrl: string | null;
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  if (env.PRIVY_MODE !== "simulator") return { notFound: true };

  const docId = ctx.params?.docId;
  if (typeof docId !== "string") return { notFound: true };

  await Db.connect();
  const doc = await SimPrivyDoc.findOne({ docId }).lean();
  if (!doc) return { notFound: true };

  const token = typeof ctx.query.token === "string" ? ctx.query.token : null;
  let myToken: string | null = null;
  let canSign = false;
  if (token) {
    const matched = doc.signers.find((s) => s.signingToken === token);
    if (matched && !matched.signedAt) {
      myToken = token;
      canSign = true;
    }
  }

  // If linked to a purchase, post-signing always returns to the unified
  // /pay page — user picks Flip or Manual + triggers the payment from there.
  let paymentUrl: string | null = null;
  if (doc.purchaseId) {
    paymentUrl = `/dashboard/purchases/${String(doc.purchaseId)}/pay`;
  }

  // Already-signed bounce: if a logged-in user reloads after signing, take
  // them straight to the next step (payment page) rather than the sim screen.
  if (doc.status === "signed" && paymentUrl) {
    return {
      redirect: { destination: paymentUrl, permanent: false },
    };
  }

  return {
    props: {
      docId: doc.docId,
      templateName: doc.templateName,
      status: doc.status,
      expiresAt: doc.expiresAt.toISOString(),
      signers: doc.signers.map((s) => ({
        email: s.email,
        name: s.name,
        signedAt: s.signedAt ? new Date(s.signedAt).toISOString() : null,
        isYou: token != null && s.signingToken === token,
      })),
      canSign,
      myToken,
      paymentUrl,
    },
  };
};

const STATUS_BADGE: Record<Props["status"], { label: string; cn: string }> = {
  sent: { label: "Menunggu tanda tangan", cn: "bg-amber-50 text-amber-700 ring-amber-200" },
  viewed: { label: "Dilihat", cn: "bg-blue-50 text-blue-700 ring-blue-200" },
  signed: { label: "Sudah ditandatangani", cn: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  expired: { label: "Kadaluarsa", cn: "bg-slate-50 text-slate-500 ring-slate-200" },
  rejected: { label: "Ditolak", cn: "bg-red-50 text-red-700 ring-red-200" },
};

export default function PrivySimPage(props: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const [signing, setSigning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sign = async () => {
    if (!props.myToken) return;
    setError(null);
    const ok = await confirm({
      title: "Tanda tangani dokumen ini?",
      description:
        "Tindakan tidak dapat dibatalkan. Pastikan Anda sudah membaca seluruh isi perjanjian sebelum menandatangani.",
      confirmLabel: "Tanda tangani",
    });
    if (!ok) return;
    setSigning(true);
    try {
      const r = await fetch(`/api/sim/privy/${props.docId}/sign?token=${props.myToken}`, {
        method: "POST",
      });
      const j = await r.json();
      if (!j.ok) {
        setError(j.error?.message ?? "Gagal menandatangani");
        return;
      }
      // If signing completed and a Flip payment URL is available, jump there
      if (j.data?.allSigned && j.data?.paymentUrl) {
        router.push(j.data.paymentUrl);
        return;
      }
      router.replace(router.asPath);
    } finally {
      setSigning(false);
    }
  };

  return (
    <>
      <PageTitle title="Tanda tangan dokumen" />
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <header className="border-b border-slate-200 bg-white">
        <div className="container flex h-16 items-center justify-between">
          <Logo />
        </div>
      </header>

      <main className="container max-w-5xl py-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* PDF Preview */}
          <div className="lg:col-span-2">
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2">
                <p className="font-mono text-xs text-slate-500">{props.docId}</p>
                <a
                  href={`/api/sim/privy/${props.docId}/pdf`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-ocean-600 hover:underline"
                >
                  Buka di tab baru
                </a>
              </div>
              <iframe
                src={`/api/sim/privy/${props.docId}/pdf`}
                className="h-[80vh] w-full"
                title="Document preview"
              />
            </div>
          </div>

          {/* Sign panel */}
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                {props.templateName}
              </p>
              <span
                className={cn(
                  "mt-2 inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                  STATUS_BADGE[props.status].cn
                )}
              >
                {STATUS_BADGE[props.status].label}
              </span>

              <p className="mt-3 text-xs text-slate-500">
                Berlaku hingga {new Date(props.expiresAt).toLocaleString("id-ID")}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-900">Penandatangan</h3>
              <ul className="mt-3 space-y-3">
                {props.signers.map((s) => (
                  <li key={s.email} className="flex items-start gap-2">
                    <span
                      className={cn(
                        "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
                        s.signedAt
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-100 text-slate-400"
                      )}
                    >
                      {s.signedAt ? <Check className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {s.name}
                        {s.isYou && (
                          <span className="ml-1 rounded-full bg-ocean-100 px-1.5 text-xs text-ocean-800">
                            Anda
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-slate-500">{s.email}</p>
                      {s.signedAt && (
                        <p className="mt-0.5 text-xs text-emerald-600">
                          Ditandatangani{" "}
                          {new Date(s.signedAt).toLocaleString("id-ID", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {props.status === "signed" && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                <div className="flex items-center gap-2 font-medium">
                  <Check className="h-4 w-4" /> Dokumen telah ditandatangani lengkap
                </div>
                <p className="mt-1 text-xs">
                  E-meterai sudah ditambahkan ke dokumen. Versi final dapat diunduh.
                </p>
                {props.paymentUrl && (
                  <a
                    href={props.paymentUrl}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
                  >
                    Lanjut ke pembayaran
                  </a>
                )}
              </div>
            )}

            {props.status === "expired" && (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                <Clock className="h-4 w-4" /> Tautan kadaluarsa.
              </div>
            )}

            {props.status === "sent" && props.canSign && (
              <Button
                size="lg"
                className="w-full bg-emerald-600 hover:bg-emerald-700"
                onClick={sign}
                disabled={signing}
              >
                <FileSignature className="mr-2 h-5 w-5" />
                {signing ? "Menandatangani…" : "Tanda tangani sekarang"}
              </Button>
            )}

            {props.status === "sent" && !props.canSign && (
              <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                <X className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-medium">Tautan tanda tangan tidak ditemukan</p>
                  <p className="mt-0.5 text-xs">
                    Setiap penandatangan menerima tautan unik. Periksa email/WhatsApp Anda untuk
                    tautan dengan token yang valid.
                  </p>
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                <AlertTriangle className="h-4 w-4" /> {error}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
    </>
  );
}
