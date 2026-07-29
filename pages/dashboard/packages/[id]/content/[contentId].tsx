import Link from "next/link";
import type { GetServerSideProps } from "next";
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { Db } from "@/lib/db/client";
import { ServicePackage } from "@/lib/db/models";
import { PackageContentService } from "@/lib/services/PackageContentService";
import { serializeContent, type ContentDto } from "@/lib/api/contentSerializer";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { RichContent } from "@/components/ui/RichContent";
import { ArrowLeft, ArrowDown, ArrowUp, ImageOff, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/lib/db/types";
import { Card } from "@/components/ui/card";
import { Reveal } from "@/components/ui/Reveal";

type Props = {
  email: string;
  name: string;
  role: UserRole;
  packageId: string;
  packageName: string;
  packageImageKey: string | null;
  content: ContentDto;
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await requireLiveStatus(ctx, "dashboard.read");
  if ("redirect" in result) return result;

  const id = ctx.params?.id;
  const contentId = ctx.params?.contentId;
  if (typeof id !== "string" || typeof contentId !== "string") return { notFound: true };

  await Db.connect();
  const pkg = await ServicePackage.findById(id).select("name imageKey").lean();
  if (!pkg) return { notFound: true };

  try {
    const doc = await PackageContentService.getForSubscriber(
      contentId,
      result.user.id,
      result.user.role
    );
    if (String(doc.packageId) !== id) return { notFound: true };
    return {
      props: {
        email: result.user.email,
        name: result.user.name,
        role: result.user.role,
        packageId: id,
        packageName: pkg.name,
        packageImageKey: pkg.imageKey ?? null,
        content: serializeContent(doc),
      },
    };
  } catch (err) {
    const code = (err as Error).message;
    if (code === "NO_SUBSCRIPTION") {
      return { redirect: { destination: `/dashboard/packages/${id}`, permanent: false } };
    }
    return { notFound: true };
  }
};

const OUTCOME_LABEL: Record<string, string> = {
  tp1: "TP 1",
  tp2: "TP 2",
  tp3: "TP 3",
  sl: "Stop Loss",
  breakeven: "BE",
  manual: "Close manual",
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ContentDetailPage(props: Props) {
  const c = props.content;
  const s = c.signal;

  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href={`/dashboard/packages/${props.packageId}`}
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke {props.packageName}
        </Link>

        {c.type === "signal" && s ? (
          <Reveal>
          <Card variant="glass" className="overflow-hidden rounded-3xl p-0">
            <header
              className={cn(
                "flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm font-medium",
                s.direction === "BUY"
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-rose-50 text-rose-800"
              )}
            >
              <div className="flex items-center gap-2">
                {s.direction === "BUY" ? (
                  <ArrowUp className="h-4 w-4" />
                ) : (
                  <ArrowDown className="h-4 w-4" />
                )}
                <span>{s.direction}</span>
                <span className="font-mono text-base font-bold tracking-wide">{s.pair}</span>
                {s.timeframe && (
                  <span className="rounded bg-white/70 px-1.5 py-0.5 font-mono text-xs font-medium">
                    {s.timeframe}
                  </span>
                )}
              </div>
              <span
                className={cn(
                  "rounded px-2 py-0.5 text-xs font-medium",
                  s.status === "active"
                    ? "bg-white/80 text-slate-700"
                    : s.status === "closed"
                    ? "bg-slate-200 text-slate-700"
                    : "bg-slate-100 text-slate-500"
                )}
              >
                {s.status === "active"
                  ? "Active"
                  : s.status === "closed"
                  ? "Closed"
                  : "Cancelled"}
              </span>
            </header>

            <div className="space-y-5 px-5 py-5">
              <div>
                <h1 className="text-display-sm font-semibold text-navy-900">{c.title}</h1>
                <p className="mt-1 text-xs text-slate-500">
                  {c.publishedAt ? formatDate(c.publishedAt) : formatDate(c.createdAt)}
                </p>
              </div>

              <dl className="clay-navy grid grid-cols-3 gap-3 rounded-2xl p-4 text-sm">
                <div>
                  <dt className="eyebrow text-white/60">Entry</dt>
                  <dd className="mt-0.5 font-mono font-semibold tabular-nums text-white">{s.entry}</dd>
                </div>
                <div>
                  <dt className="eyebrow text-white/60">Stop Loss</dt>
                  <dd className="mt-0.5 font-mono font-semibold tabular-nums text-rose-300">{s.stopLoss}</dd>
                </div>
                <div>
                  <dt className="eyebrow text-white/60">Take Profit</dt>
                  <dd className="mt-0.5 font-mono font-semibold tabular-nums text-emerald-300">
                    {s.takeProfit.join(" / ")}
                  </dd>
                </div>
              </dl>

              {s.riskNote && (
                <div className="rounded-xl border-l-2 border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
                  <p className="font-medium">Catatan risiko</p>
                  <p className="mt-1">{s.riskNote}</p>
                </div>
              )}

              {c.body && <RichContent html={c.body} />}

              {(s.status === "closed" || s.status === "cancelled") && s.result && (
                <div className="clay-sm rounded-2xl border border-zinc-200 bg-zinc-50/60 px-4 py-3 text-sm">
                  <h3 className="font-semibold text-navy-900">Hasil signal</h3>
                  <dl className="mt-2 grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <dt className="text-slate-500">Outcome</dt>
                      <dd
                        className={cn(
                          "mt-0.5 inline-block rounded px-1.5 py-0.5 font-medium",
                          s.result.outcome === "sl"
                            ? "bg-rose-100 text-rose-800"
                            : s.result.outcome === "breakeven"
                            ? "bg-slate-200 text-slate-700"
                            : "bg-emerald-100 text-emerald-800"
                        )}
                      >
                        {OUTCOME_LABEL[s.result.outcome] ?? s.result.outcome}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Pips</dt>
                      <dd className="mt-0.5 font-mono font-medium">{s.result.pips ?? "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Ditutup</dt>
                      <dd className="mt-0.5 text-xs">{formatDate(s.result.closedAt)}</dd>
                    </div>
                  </dl>
                  {s.result.note && (
                    <p className="mt-3 text-slate-700">{s.result.note}</p>
                  )}
                </div>
              )}
            </div>
          </Card>
          </Reveal>
        ) : (
          <Reveal>
          <Card variant="glass" className="rounded-3xl p-6">
            <div className="flex items-start gap-3">
              <div className="clay-accent flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-2xl text-white">
                {props.packageImageKey ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/files/${props.packageImageKey}`}
                    alt=""
                    className="h-full w-full rounded-2xl object-cover"
                  />
                ) : (
                  <FileText className="h-5 w-5 text-white" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="eyebrow">{props.packageName}</p>
                <h1 className="mt-1 text-display-sm font-bold text-navy-900">{c.title}</h1>
                <p className="mt-1 text-xs text-slate-500">
                  {c.publishedAt ? formatDate(c.publishedAt) : formatDate(c.createdAt)}
                </p>
              </div>
            </div>
            {c.body && (
              <div className="mt-6 border-t border-zinc-100 pt-6">
                <RichContent html={c.body} />
              </div>
            )}
          </Card>
          </Reveal>
        )}

        {!c.body && (
          <Card variant="muted" className="border-dashed p-4 text-center text-xs text-slate-500">
            Belum ada deskripsi tambahan untuk konten ini.
          </Card>
        )}

        <div className="flex items-center justify-between">
          <ImageOff className="hidden" />
          <Link
            href={`/dashboard/packages/${props.packageId}`}
            className="text-sm font-medium text-accent2-600 hover:underline"
          >
            ← Lihat semua konten {props.packageName}
          </Link>
        </div>
      </div>
    </>
  );
}

ContentDetailPage.getLayout = withDashboardLayout("Detail Konten");
