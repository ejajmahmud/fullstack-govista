import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  ImageOff,
  FileText,
  Sparkles,
  ChevronRight,
  IdCard,
  FileSignature,
  Download,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ContentDto } from "@/lib/api/contentSerializer";
import type { UserRole } from "@/lib/db/types";
import { HtmlSanitizer } from "@/lib/html/sanitize";
import { Card } from "@/components/ui/card";
import { Reveal } from "@/components/ui/Reveal";
import { MarketLine } from "@/components/brand/MarketLine";

type Props = { email: string; name: string; role: UserRole; packageId: string };

type AgreementItem = {
  purchaseId: string;
  purchaseNo: string;
  packageName: string;
  agreementVersion: string | null;
  agreementSignedAt: string | null;
  agreementDocId: string | null;
  purchaseStatus: string;
  paidAt: string | null;
  previewUrl: string;
  downloadUrl: string;
};

type PkgInfo = {
  id: string;
  name: string;
  type: string;
  imageKey: string | null;
  responsiblePerson: { name: string; licenseNumber: string } | null;
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await requireLiveStatus(ctx, "dashboard.read");
  if ("redirect" in result) return result;
  const id = ctx.params?.id;
  if (typeof id !== "string") return { notFound: true };
  return {
    props: {
      email: result.user.email,
      name: result.user.name,
      role: result.user.role,
      packageId: id,
    },
  };
};

type FeedState =
  | { status: "loading" }
  | { status: "ready"; pkg: PkgInfo | null; items: ContentDto[] }
  | { status: "forbidden" }
  | { status: "notFound" };

type TypeFilter = "all" | "signal" | "post" | "perjanjian";

export default function PackageFeedPage(props: Props) {
  const [state, setState] = useState<FeedState>({ status: "loading" });
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");

  const [agreementsLoading, setAgreementsLoading] = useState(false);
  const [agreements, setAgreements] = useState<AgreementItem[] | null>(null);
  const [previewing, setPreviewing] = useState<AgreementItem | null>(null);

  const load = useCallback(async () => {
    setState({ status: "loading" });
    // Perjanjian tab uses content API only to fetch package header.
    const params = new URLSearchParams();
    if (typeFilter === "signal" || typeFilter === "post") params.set("type", typeFilter);
    const res = await fetch(`/api/packages/${props.packageId}/content?${params.toString()}`);
    if (res.status === 403) {
      setState({ status: "forbidden" });
      return;
    }
    if (res.status === 404) {
      setState({ status: "notFound" });
      return;
    }
    const j = await res.json();
    if (!j.ok) {
      setState({ status: "notFound" });
      return;
    }
    setState({ status: "ready", pkg: j.data.package, items: j.data.items });
  }, [props.packageId, typeFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  // Lazy-load agreements when the tab is first opened.
  useEffect(() => {
    if (typeFilter !== "perjanjian" || agreements !== null) return;
    setAgreementsLoading(true);
    fetch(`/api/dashboard/packages/${props.packageId}/agreements`)
      .then((r) => r.json())
      .then((j) => setAgreements(j.ok ? j.data.items : []))
      .finally(() => setAgreementsLoading(false));
  }, [typeFilter, agreements, props.packageId]);

  const headerName =
    state.status === "ready" && state.pkg ? state.pkg.name : "Konten paket";

  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href="/dashboard/subscriptions"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Langganan saya
        </Link>

        {state.status === "ready" && state.pkg && (
          <Reveal>
            <Card variant="glass" className="relative flex items-center gap-4 overflow-hidden rounded-3xl p-3 sm:p-4">
              <MarketLine
                variant="light"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-12 w-full opacity-40"
              />
              <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-2xl bg-slate-100 sm:w-32">
                {state.pkg.imageKey ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/files/${state.pkg.imageKey}`}
                    alt={state.pkg.name}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <ImageOff className="h-5 w-5 text-slate-300" />
                  </div>
                )}
              </div>
              <div className="relative min-w-0 flex-1">
                <p className="eyebrow">{state.pkg.type}</p>
                <h2 className="mt-1 truncate text-display-sm font-semibold text-navy-900">{state.pkg.name}</h2>
                {state.pkg.responsiblePerson && (
                  <div className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-tight text-slate-500">
                    <IdCard className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="min-w-0">
                      <span className="text-slate-700">
                        Penanggung Jawab: {state.pkg.responsiblePerson.name}
                      </span>
                      <span className="text-slate-400">
                        {" · Izin "}
                        <span className="font-mono">
                          {state.pkg.responsiblePerson.licenseNumber}
                        </span>
                      </span>
                    </span>
                  </div>
                )}
              </div>
            </Card>
          </Reveal>
        )}

        {state.status === "forbidden" && (
          <div className="clay-sm rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
            <p className="font-medium">Akses dibatasi.</p>
            <p className="mt-1">
              Konten paket ini hanya untuk subscriber aktif. Beli atau perpanjang paket untuk
              membuka konten.
            </p>
            <Link
              href="/dashboard/products"
              className="mt-3 inline-block text-sm font-medium text-accent2-700 hover:underline"
            >
              Lihat katalog →
            </Link>
          </div>
        )}

        {state.status === "notFound" && (
          <Card variant="muted" className="border-dashed p-12 text-center text-sm text-slate-500">
            Paket tidak ditemukan.
          </Card>
        )}

        {state.status === "ready" && (
          <>
            <div className="flex items-center justify-between">
              <div className="clay-sm inline-flex rounded-2xl border border-zinc-200 bg-white p-0.5">
                {(["all", "signal", "post"] as TypeFilter[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTypeFilter(t)}
                    className={cn(
                      "rounded-xl px-3 py-1 text-xs font-medium transition",
                      typeFilter === t ? "bg-accent2-100 text-accent2-900" : "text-slate-600"
                    )}
                  >
                    {t === "all" ? "Semua" : t === "signal" ? "Signal" : "Pos"}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setTypeFilter("perjanjian")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium transition",
                  typeFilter === "perjanjian"
                    ? "border-accent2-300 bg-accent2-100 text-accent2-900"
                    : "border-zinc-200 bg-white text-slate-600 hover:bg-slate-50"
                )}
              >
                <FileSignature className="h-3.5 w-3.5" />
                Perjanjian
              </button>
            </div>

            {typeFilter === "perjanjian" ? (
              <AgreementsTab
                loading={agreementsLoading}
                items={agreements}
                onPreview={setPreviewing}
              />
            ) : state.items.length === 0 ? (
              <Card variant="glass" className="relative overflow-hidden p-12 text-center">
                <MarketLine
                  variant="light"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full opacity-40"
                />
                <Sparkles className="relative mx-auto h-8 w-8 text-slate-300" />
                <p className="relative mt-3 text-sm text-slate-500">
                  Belum ada konten di paket ini. Pantau halaman ini — admin akan unggah signal
                  dan analisa di sini.
                </p>
              </Card>
            ) : (
              <div className="space-y-4">
                {state.items.map((it, i) => (
                  <Reveal key={it.id} index={i} inView>
                    {it.type === "signal" && it.signal ? (
                      <SignalCard item={it} packageId={props.packageId} />
                    ) : (
                      <PostCard item={it} packageId={props.packageId} />
                    )}
                  </Reveal>
                ))}
              </div>
            )}
          </>
        )}

        {previewing && (
          <AgreementPreviewModal item={previewing} onClose={() => setPreviewing(null)} />
        )}

        {state.status === "loading" && (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-32 w-full" />
            ))}
          </div>
        )}
      </div>
    </>
  );
}

PackageFeedPage.getLayout = withDashboardLayout("Konten paket");

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const OUTCOME_LABEL: Record<string, string> = {
  tp1: "TP 1",
  tp2: "TP 2",
  tp3: "TP 3",
  sl: "Stop Loss",
  breakeven: "BE",
  manual: "Close manual",
};

function SignalCard({ item, packageId }: { item: ContentDto; packageId: string }) {
  const s = item.signal!;
  const isBuy = s.direction === "BUY";
  const isClosed = s.status === "closed" || s.status === "cancelled";
  const bodyPreview = HtmlSanitizer.toPlainText(item.body, 180);

  return (
    <Link
      href={`/dashboard/packages/${packageId}/content/${item.id}`}
      className="block"
    >
      <Card interactive className="clay-press overflow-hidden rounded-3xl">
      <div
        className={cn(
          "flex items-center justify-between gap-3 px-4 py-2 text-sm font-medium",
          isBuy ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"
        )}
      >
        <div className="flex items-center gap-2">
          {isBuy ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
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
          {s.status === "active" ? "Active" : s.status === "closed" ? "Closed" : "Cancelled"}
        </span>
      </div>

      <div className="px-4 py-3">
        <p className="text-sm font-semibold text-navy-900">{item.title}</p>
        <p className="mt-0.5 text-xs text-slate-500">
          {item.publishedAt ? formatDate(item.publishedAt) : formatDate(item.createdAt)}
        </p>

        <dl className="clay-navy mt-3 grid grid-cols-3 gap-3 rounded-2xl p-3 text-sm">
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
          <p className="mt-3 rounded-xl border-l-2 border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
            {s.riskNote}
          </p>
        )}

        {bodyPreview && (
          <p className="mt-3 line-clamp-2 text-sm text-slate-600">{bodyPreview}</p>
        )}

        {isClosed && s.result && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <span className="font-medium text-slate-700">Result:</span>
            <span
              className={cn(
                "rounded px-1.5 py-0.5 font-medium",
                s.result.outcome === "sl"
                  ? "bg-rose-100 text-rose-800"
                  : s.result.outcome === "breakeven"
                  ? "bg-slate-100 text-slate-700"
                  : "bg-emerald-100 text-emerald-800"
              )}
            >
              {OUTCOME_LABEL[s.result.outcome] ?? s.result.outcome}
            </span>
            {s.result.pips !== null && s.result.pips !== undefined && (
              <span className="font-mono text-slate-600">{s.result.pips} pips</span>
            )}
            <span className="ml-auto text-slate-500">{formatDate(s.result.closedAt)}</span>
          </div>
        )}

        <div className="mt-3 flex items-center justify-end text-xs font-medium text-accent2-600">
          Baca selengkapnya <ChevronRight className="h-3 w-3" />
        </div>
      </div>
      </Card>
    </Link>
  );
}

function PostCard({ item, packageId }: { item: ContentDto; packageId: string }) {
  const bodyPreview = HtmlSanitizer.toPlainText(item.body, 220);
  return (
    <Link
      href={`/dashboard/packages/${packageId}/content/${item.id}`}
      className="block"
    >
      <Card variant="glass" interactive className="clay-press rounded-3xl p-4">
        <div className="flex items-start gap-3">
          <div className="clay-accent flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl">
            <FileText className="h-4 w-4 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-navy-900">{item.title}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {item.publishedAt ? formatDate(item.publishedAt) : formatDate(item.createdAt)}
            </p>
            {bodyPreview && (
              <p className="mt-3 line-clamp-3 text-sm text-slate-600">{bodyPreview}</p>
            )}
            <div className="mt-3 flex items-center text-xs font-medium text-accent2-600">
              Baca selengkapnya <ChevronRight className="h-3 w-3" />
            </div>
          </div>
        </div>
      </Card>
    </Link>
  );
}

function AgreementsTab({
  loading,
  items,
  onPreview,
}: {
  loading: boolean;
  items: AgreementItem[] | null;
  onPreview: (item: AgreementItem) => void;
}) {
  if (loading || items === null) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 2 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full" />
        ))}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <Card variant="muted" className="border-dashed p-12 text-center">
        <FileSignature className="mx-auto h-8 w-8 text-slate-300" />
        <p className="mt-3 text-sm text-slate-500">
          Belum ada perjanjian tertandatangani untuk paket ini.
        </p>
      </Card>
    );
  }
  return (
    <ul className="space-y-2">
      {items.map((a, i) => (
        <Reveal key={a.purchaseId} index={i} inView>
        <li
          className="clay-sm clay-press flex items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-4 transition hover:border-accent2-300"
        >
          <div className="clay-accent flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl">
            <FileSignature className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs uppercase tracking-wider text-slate-400">
              {a.purchaseNo}
            </p>
            <p className="mt-0.5 text-sm font-medium text-navy-900">
              Perjanjian Layanan
              {a.agreementVersion && (
                <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                  {a.agreementVersion}
                </span>
              )}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Ditandatangani{" "}
              {a.agreementSignedAt ? formatDate(a.agreementSignedAt) : "—"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onPreview(a)}
            className="shrink-0 rounded-xl border border-accent2-300 bg-accent2-50 px-3 py-1.5 text-xs font-medium text-accent2-700 hover:bg-accent2-100"
          >
            Lihat
          </button>
          <a
            href={a.downloadUrl}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            title="Download PDF"
            aria-label="Unduh PDF perjanjian"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
        </li>
        </Reveal>
      ))}
    </ul>
  );
}

function AgreementPreviewModal({
  item,
  onClose,
}: {
  item: AgreementItem;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
      <div className="clay flex h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
              {item.purchaseNo}
            </p>
            <p className="text-sm font-semibold text-slate-900">
              Perjanjian Layanan
              {item.agreementVersion && (
                <span className="ml-1.5 text-xs font-normal text-slate-500">
                  {item.agreementVersion}
                </span>
              )}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a href={item.downloadUrl}>
              <Button variant="outline" size="sm">
                <Download className="mr-1 h-4 w-4" /> Unduh PDF
              </Button>
            </a>
            <Button variant="ghost" size="sm" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="flex-1 overflow-hidden bg-slate-100">
          <iframe
            src={item.previewUrl}
            title={`Perjanjian ${item.purchaseNo}`}
            className="h-full w-full"
          />
        </div>
      </div>
    </div>
  );
}
