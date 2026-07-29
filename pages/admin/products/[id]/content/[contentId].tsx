import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import type { GetServerSideProps } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { Db } from "@/lib/db/client";
import { PackageContent, ServicePackage } from "@/lib/db/models";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { ContentForm, type ContentFormValue } from "@/components/admin/ContentForm";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { SIGNAL_OUTCOMES, type SignalOutcome } from "@/lib/db/types";
import { serializeContent, type ContentDto } from "@/lib/api/contentSerializer";
import toast from "react-hot-toast";

type Props = {
  email: string;
  name: string;
  packageId: string;
  packageName: string;
  content: ContentDto;
  justSaved: boolean;
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user) {
    return { redirect: { destination: "/login", permanent: false } };
  }
  if (!PermissionMatrix.can(session.user.role, "packages.manage")) {
    return { redirect: { destination: PermissionMatrix.landingRoute(session.user.role), permanent: false } };
  }
  const id = ctx.params?.id;
  const contentId = ctx.params?.contentId;
  if (typeof id !== "string" || typeof contentId !== "string") return { notFound: true };

  await Db.connect();
  const [pkg, doc] = await Promise.all([
    ServicePackage.findById(id).select("name"),
    PackageContent.findById(contentId),
  ]);
  if (!pkg || !doc) return { notFound: true };
  if (String(doc.packageId) !== id) return { notFound: true };

  return {
    props: {
      email: session.user.email ?? "",
      name: session.user.name ?? "",
      packageId: id,
      packageName: pkg.name,
      content: serializeContent(doc),
      justSaved: typeof ctx.query.saved === "string",
    },
  };
};

const OUTCOME_LABEL: Record<SignalOutcome, string> = {
  tp1: "Take Profit 1",
  tp2: "Take Profit 2",
  tp3: "Take Profit 3",
  sl: "Stop Loss",
  breakeven: "Break-even",
  manual: "Close manual",
};

function dtoToForm(dto: ContentDto): ContentFormValue {
  return {
    id: dto.id,
    type: dto.type,
    title: dto.title,
    body: dto.body ?? "",
    signal: dto.signal
      ? {
          pair: dto.signal.pair,
          direction: dto.signal.direction,
          entry: String(dto.signal.entry),
          stopLoss: String(dto.signal.stopLoss),
          takeProfit: dto.signal.takeProfit.map(String),
          timeframe: dto.signal.timeframe ?? "",
          riskNote: dto.signal.riskNote ?? "",
        }
      : {
          pair: "",
          direction: "BUY",
          entry: "",
          stopLoss: "",
          takeProfit: [""],
          timeframe: "",
          riskNote: "",
        },
    publish: dto.isPublished,
  };
}

export default function EditContentPage(props: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const togglePublish = async () => {
    setBusy(true);
    try {
      const path = props.content.isPublished ? "unpublish" : "publish";
      const res = await fetch(`/api/admin/content/${props.content.id}/${path}`, {
        method: "POST",
      });
      const j = await res.json();
      if (!j.ok) {
        toast.error(j.error?.message ?? "Gagal");
        return;
      }
      toast.success(props.content.isPublished ? "Konten disembunyikan" : "Konten ditayangkan");
      router.replace(router.asPath);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href={`/admin/products/${props.packageId}/content`}
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke daftar
        </Link>

        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              {props.content.title}
            </h2>
            <p className="mt-1 text-sm text-slate-500">{props.packageName}</p>
          </div>
          <Button variant="outline" onClick={togglePublish} disabled={busy}>
            {props.content.isPublished ? (
              <>
                <EyeOff className="mr-1 h-4 w-4" /> Sembunyikan
              </>
            ) : (
              <>
                <Eye className="mr-1 h-4 w-4" /> Tayangkan
              </>
            )}
          </Button>
        </div>

        {props.justSaved && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            Tersimpan.
          </div>
        )}

        <ContentForm
          mode="edit"
          packageId={props.packageId}
          initial={dtoToForm(props.content)}
        />

        {props.content.type === "signal" &&
          props.content.signal &&
          props.content.signal.status === "active" && (
            <CloseSignalPanel contentId={props.content.id} />
          )}

        {props.content.signal?.result && (
          <div className="clay-sm border border-slate-200 bg-slate-50 p-4">
            <h3 className="text-sm font-semibold text-slate-900">Hasil signal</h3>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
              <dt className="text-slate-500">Outcome</dt>
              <dd className="font-medium">
                {OUTCOME_LABEL[props.content.signal.result.outcome]}
              </dd>
              <dt className="text-slate-500">Pips</dt>
              <dd>{props.content.signal.result.pips ?? "—"}</dd>
              <dt className="text-slate-500">Ditutup</dt>
              <dd>
                {new Date(props.content.signal.result.closedAt).toLocaleString("id-ID")}
              </dd>
              {props.content.signal.result.note && (
                <>
                  <dt className="text-slate-500">Catatan</dt>
                  <dd>{props.content.signal.result.note}</dd>
                </>
              )}
            </dl>
          </div>
        )}
      </div>
    </>
  );
}

EditContentPage.getLayout = withDashboardLayout("Edit Konten");

function CloseSignalPanel({ contentId }: { contentId: string }) {
  const router = useRouter();
  const [outcome, setOutcome] = useState<SignalOutcome>("tp1");
  const [pips, setPips] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/content/${contentId}/close-signal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outcome,
          pips: pips ? Number(pips) : undefined,
          note: note || undefined,
        }),
      });
      const j = await res.json();
      if (!j.ok) {
        setError(j.error?.message ?? "Gagal close signal");
        return;
      }
      router.replace(router.asPath);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="clay-sm space-y-3 p-4">
      <h3 className="text-sm font-semibold text-slate-900">Tutup signal</h3>
      <p className="text-xs text-slate-500">
        Tandai signal sebagai selesai dan catat hasilnya. Setelah ditutup, tidak bisa dibuka kembali.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="outcome">Outcome</Label>
          <select
            id="outcome"
            value={outcome}
            onChange={(e) => setOutcome(e.target.value as SignalOutcome)}
            className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
          >
            {SIGNAL_OUTCOMES.map((o) => (
              <option key={o} value={o}>
                {OUTCOME_LABEL[o]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pips">Pips (opsional)</Label>
          <Input
            id="pips"
            type="number"
            step="any"
            value={pips}
            onChange={(e) => setPips(e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="note">Catatan (opsional)</Label>
        <Textarea id="note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end">
        <Button type="submit" disabled={busy} variant="outline">
          {busy ? "Memproses…" : "Tutup signal"}
        </Button>
      </div>
    </form>
  );
}
