import { useState } from "react";
import { useRouter } from "next/router";
import type { GetServerSideProps } from "next";
import { Db } from "@/lib/db/client";
import { SimFlipBill } from "@/lib/db/models";
import { env } from "@/lib/env";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Check, X, Clock, AlertTriangle } from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";
import { PageTitle } from "@/components/PageTitle";

type Props = {
  billId: string;
  status: "pending" | "paid" | "failed" | "expired";
  amount: number;
  externalId: string;
  expiresAt: string;
  successRedirect: string | null;
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  if (env.FLIP_MODE !== "simulator") {
    return { notFound: true };
  }
  const billId = ctx.params?.billId;
  if (typeof billId !== "string") return { notFound: true };

  await Db.connect();
  const bill = await SimFlipBill.findOne({ billId }).lean();
  if (!bill) return { notFound: true };

  return {
    props: {
      billId: bill.billId,
      status: bill.status,
      amount: bill.amount,
      externalId: bill.externalId,
      expiresAt: bill.expiresAt.toISOString(),
      successRedirect: bill.successRedirect ?? null,
    },
  };
};

export default function SimFlipPage(props: Props) {
  const router = useRouter();
  const [working, setWorking] = useState<null | "paid" | "failed" | "expired">(null);
  const [error, setError] = useState<string | null>(null);
  type Done = "paid" | "failed" | "expired";
  const [done, setDone] = useState<Done | null>(
    props.status === "pending" ? null : (props.status as Done)
  );

  const submit = async (action: "paid" | "failed" | "expired") => {
    setError(null);
    setWorking(action);
    try {
      const res = await fetch(`/api/sim/flip/${props.billId}/${action}`, { method: "POST" });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Aksi gagal");
        setWorking(null);
        return;
      }
      setDone(action);
      // Auto-redirect on success after a short pause to let webhook finalize
      if (action === "paid" && props.successRedirect) {
        setTimeout(() => {
          router.push(`${props.successRedirect}?success=1&purchase=${props.externalId}`);
        }, 1500);
      }
    } catch (e) {
      setError((e as Error).message);
      setWorking(null);
    }
  };

  return (
    <>
      <PageTitle title="Pembayaran Flip" />
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <header className="border-b border-slate-200 bg-white">
        <div className="container flex h-16 items-center justify-between">
          <Logo />
        </div>
      </header>

      <main className="container max-w-xl py-10">
        <div className="rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-center text-sm font-medium uppercase tracking-wider text-slate-500">
            Pembayaran
          </h1>
          <p className="mt-2 text-center text-4xl font-bold text-slate-900">
            {formatIDR(props.amount)}
          </p>
          <p className="mt-1 text-center text-xs text-slate-400">
            {props.externalId} · {props.billId}
          </p>

          <div className="my-6 border-t border-dashed border-slate-200" />

          {done ? (
            <ResultPanel
              state={done}
              externalId={props.externalId}
              successRedirect={props.successRedirect}
              onRetryRedirect={() =>
                props.successRedirect && router.push(`${props.successRedirect}?purchase=${props.externalId}`)
              }
            />
          ) : (
            <div className="space-y-3">
              <Button
                onClick={() => submit("paid")}
                disabled={!!working}
                className="w-full bg-emerald-600 hover:bg-emerald-700"
              >
                <Check className="mr-1 h-4 w-4" />
                {working === "paid" ? "Memproses pembayaran…" : "Simulate paid (✓ berhasil)"}
              </Button>
              <Button
                onClick={() => submit("failed")}
                disabled={!!working}
                variant="destructive"
                className="w-full"
              >
                <X className="mr-1 h-4 w-4" />
                {working === "failed" ? "Memproses…" : "Simulate failed"}
              </Button>
              <Button
                onClick={() => submit("expired")}
                disabled={!!working}
                variant="outline"
                className="w-full"
              >
                <Clock className="mr-1 h-4 w-4" />
                {working === "expired" ? "Memproses…" : "Simulate expired"}
              </Button>
            </div>
          )}

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4" /> {error}
            </div>
          )}

          <p className="mt-6 text-center text-xs text-slate-400">
            Bill berlaku hingga {new Date(props.expiresAt).toLocaleString("id-ID")}
          </p>
        </div>
      </main>
    </div>
    </>
  );
}

function ResultPanel({
  state,
  externalId,
  successRedirect,
  onRetryRedirect,
}: {
  state: "paid" | "failed" | "expired";
  externalId: string;
  successRedirect: string | null;
  onRetryRedirect: () => void;
}) {
  const cfg: Record<typeof state, { color: string; icon: React.ReactNode; title: string; sub: string }> = {
    paid: {
      color: "text-emerald-700",
      icon: <Check className="h-10 w-10" />,
      title: "Pembayaran berhasil",
      sub: "Mengarahkan ke halaman langganan…",
    },
    failed: {
      color: "text-red-700",
      icon: <X className="h-10 w-10" />,
      title: "Pembayaran gagal",
      sub: "Anda dapat mencoba kembali dari halaman pembelian.",
    },
    expired: {
      color: "text-slate-600",
      icon: <Clock className="h-10 w-10" />,
      title: "Bill kadaluarsa",
      sub: "Silakan buat pesanan baru.",
    },
  };
  const c = cfg[state];
  return (
    <div className={cn("flex flex-col items-center text-center", c.color)}>
      {c.icon}
      <h2 className="mt-3 text-xl font-bold">{c.title}</h2>
      <p className="mt-1 text-sm text-slate-600">{c.sub}</p>
      <p className="mt-3 text-xs text-slate-400">{externalId}</p>
      {state !== "paid" && successRedirect && (
        <Button variant="outline" onClick={onRetryRedirect} className="mt-4">
          Kembali ke pembelian
        </Button>
      )}
    </div>
  );
}
