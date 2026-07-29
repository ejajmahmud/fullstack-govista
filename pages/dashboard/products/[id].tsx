import { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { Db } from "@/lib/db/client";
import { ServicePackage, Subscription } from "@/lib/db/models";
import type { PackageType, UserRole } from "@/lib/db/types";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Reveal } from "@/components/ui/Reveal";
import { ArrowLeft, Check, ImageOff, ShoppingCart, Lock, CheckCircle2, Ticket, X } from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";

type Props = {
  email: string;
  name: string;
  role: UserRole;
  canPurchase: boolean;
  alreadySubscribed: boolean;
  subscriptionEndDate: string | null;
  product: {
    id: string;
    name: string;
    type: PackageType;
    description: string;
    imageKey: string | null;
    price: number;
    durationDays: number;
    features: string[];
  };
};

const TYPE_LABEL: Record<PackageType, string> = {
  education: "Education",
  signal: "Signal",
  ea: "EA / Auto Trade",
  combo: "Combo",
};

const TYPE_BADGE: Record<PackageType, string> = {
  education: "bg-blue-50 text-blue-700 ring-blue-200",
  signal: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  ea: "bg-purple-50 text-purple-700 ring-purple-200",
  combo: "bg-amber-50 text-amber-700 ring-amber-200",
};

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await requireLiveStatus(ctx, "dashboard.read");
  if ("redirect" in result) return result;
  if (result.user.role === "super_admin") {
    return { redirect: { destination: "/admin", permanent: false } };
  }
  const id = ctx.params?.id;
  if (typeof id !== "string") return { notFound: true };

  await Db.connect();
  const p = await ServicePackage.findOne({ _id: id, isActive: true }).lean();
  if (!p) return { notFound: true };

  const activeSub = await Subscription.findOne({
    userId: result.user.id,
    packageId: p._id,
    status: "active",
  })
    .select("endDate")
    .lean();

  return {
    props: {
      email: result.user.email,
      name: result.user.name,
      role: result.user.role,
      canPurchase: result.user.status === "active",
      alreadySubscribed: !!activeSub,
      subscriptionEndDate: activeSub?.endDate ? activeSub.endDate.toISOString() : null,
      product: {
        id: String(p._id),
        name: p.name,
        type: p.type as PackageType,
        description: p.description,
        imageKey: p.imageKey ?? null,
        price: p.price,
        durationDays: p.durationDays,
        features: p.features ?? [],
      },
    },
  };
};

/**
 * Minimal markdown-ish renderer: split into paragraphs by blank lines,
 * preserve single line breaks. No external dep needed for Phase 1 product copy.
 */
function renderDescription(md: string): React.ReactNode {
  const blocks = md.trim().split(/\n{2,}/);
  return blocks.map((block, i) => (
    <p key={i} className="whitespace-pre-line">
      {block}
    </p>
  ));
}

type VoucherApplied = {
  code: string;
  discountPct: number;
  originalAmount: number;
  discountAmount: number;
  finalAmount: number;
};

export default function ProductDetailPage(props: Props) {
  const router = useRouter();
  const p = props.product;
  const [buying, setBuying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [voucherInput, setVoucherInput] = useState("");
  const [voucherApplying, setVoucherApplying] = useState(false);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [voucher, setVoucher] = useState<VoucherApplied | null>(null);

  const displayPrice = voucher?.finalAmount ?? p.price;

  const onApplyVoucher = async () => {
    setVoucherError(null);
    if (!voucherInput.trim()) {
      setVoucherError("Masukkan kode voucher");
      return;
    }
    setVoucherApplying(true);
    try {
      const res = await fetch("/api/vouchers/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: voucherInput.trim(), packageId: p.id }),
      });
      const json = await res.json();
      if (!json.ok) {
        setVoucherError(json.error?.message ?? "Gagal memvalidasi voucher");
        setVoucher(null);
        return;
      }
      setVoucher({
        code: json.data.code,
        discountPct: json.data.discountPct,
        originalAmount: json.data.originalAmount,
        discountAmount: json.data.discountAmount,
        finalAmount: json.data.finalAmount,
      });
    } finally {
      setVoucherApplying(false);
    }
  };

  const onRemoveVoucher = () => {
    setVoucher(null);
    setVoucherInput("");
    setVoucherError(null);
  };

  const onBuy = async () => {
    setError(null);
    setBuying(true);
    try {
      const res = await fetch("/api/purchases/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packageId: p.id,
          ...(voucher ? { voucherCode: voucher.code } : {}),
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message ?? "Tidak dapat memulai pembelian");
        setBuying(false);
        return;
      }
      // New checkout: server returns nextUrl (sign first) or paymentUrl (legacy)
      const target = json.data.nextUrl ?? json.data.paymentUrl;
      if (!target) {
        setError("Tidak ada URL berikutnya dari server");
        setBuying(false);
        return;
      }
      router.push(target);
    } catch (e) {
      setError((e as Error).message);
      setBuying(false);
    }
  };

  return (
    <>
      <div className="mx-auto max-w-4xl space-y-6">
        <Link
          href="/dashboard/products"
          className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke katalog
        </Link>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Image / hero — always 16:9 landscape for consistency with catalog */}
          <Reveal className="overflow-hidden rounded-3xl border border-zinc-200/60 bg-zinc-100 shadow-e2">
            <div className="relative aspect-video overflow-hidden">
              {p.imageKey ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/files/${p.imageKey}`}
                  alt={p.name}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-slate-300">
                  <ImageOff className="h-12 w-12" />
                </div>
              )}
            </div>
          </Reveal>

          {/* Buy panel */}
          <Reveal index={1} className="space-y-4">
            <span
              className={cn(
                "inline-flex rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset",
                TYPE_BADGE[p.type]
              )}
            >
              {TYPE_LABEL[p.type]}
            </span>
            <h1 className="text-display-sm text-navy-900">
              {p.name}
            </h1>

            <Card variant="glass" className="p-5">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                {voucher ? (
                  <>
                    <span className="font-mono text-sm text-slate-400 line-through tabular-nums">
                      {formatIDR(voucher.originalAmount)}
                    </span>
                    <span className="font-mono text-3xl font-bold text-emerald-600 tabular-nums">
                      {formatIDR(voucher.finalAmount)}
                    </span>
                  </>
                ) : (
                  <span className="font-mono text-3xl font-bold text-navy-900 tabular-nums">
                    {formatIDR(displayPrice)}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-500">Akses {p.durationDays} hari</p>

              {props.alreadySubscribed ? (
                <div className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="flex-1">
                      <p className="font-medium">Anda sudah berlangganan paket ini</p>
                      {props.subscriptionEndDate && (
                        <p className="mt-1">
                          Aktif sampai{" "}
                          {new Date(props.subscriptionEndDate).toLocaleDateString("id-ID", {
                            day: "2-digit",
                            month: "long",
                            year: "numeric",
                          })}
                          .
                        </p>
                      )}
                      <Link
                        href={`/dashboard/packages/${p.id}`}
                        className="mt-2 inline-block font-medium underline"
                      >
                        Buka konten paket →
                      </Link>
                    </div>
                  </div>
                </div>
              ) : props.canPurchase ? (
                <>
                  <Button variant="clay" className="mt-4 w-full" onClick={onBuy} disabled={buying}>
                    <ShoppingCart className="mr-2 h-4 w-4" />
                    {buying ? "Memproses…" : "Beli paket"}
                  </Button>
                  {error && (
                    <p className="mt-2 text-center text-xs text-destructive">{error}</p>
                  )}

                  {/* Voucher panel */}
                  <div className="mt-4 border-t border-slate-100 pt-4">
                    {voucher ? (
                      <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3">
                        <div className="flex items-start gap-2">
                          <Ticket className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-emerald-900">
                              Voucher{" "}
                              <span className="font-mono">{voucher.code}</span> diterapkan
                            </p>
                            <p className="mt-0.5 text-xs text-emerald-800">
                              Diskon {voucher.discountPct}% (−{formatIDR(voucher.discountAmount)})
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={onRemoveVoucher}
                            className="shrink-0 rounded-md p-1 text-emerald-700 hover:bg-emerald-100"
                            title="Hapus voucher"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <label className="text-xs font-medium text-slate-600">
                          Punya kode voucher?
                        </label>
                        <div className="mt-1.5 flex gap-2">
                          <Input
                            value={voucherInput}
                            onChange={(e) => {
                              setVoucherInput(e.target.value.toUpperCase());
                              setVoucherError(null);
                            }}
                            placeholder="Mis. LEBARAN25"
                            className="font-mono uppercase"
                            maxLength={32}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                onApplyVoucher();
                              }
                            }}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            className="rounded-xl"
                            onClick={onApplyVoucher}
                            disabled={voucherApplying || !voucherInput.trim()}
                          >
                            {voucherApplying ? "…" : "Terapkan"}
                          </Button>
                        </div>
                        {voucherError && (
                          <p className="mt-1.5 text-xs text-destructive">{voucherError}</p>
                        )}
                      </>
                    )}
                  </div>
                </>
              ) : (
                <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  <div className="flex items-start gap-2">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-medium">Pembelian terkunci</p>
                      <p className="mt-1">
                        Pembelian akan terbuka setelah verifikasi KYC Anda disetujui admin.
                        Cek status di{" "}
                        <Link href="/dashboard" className="font-medium underline">
                          beranda
                        </Link>
                        .
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </Card>

            {p.features.length > 0 && (
              <Card className="p-5">
                <h3 className="eyebrow text-accent2-600">Fitur unggulan</h3>
                <ul className="mt-3 space-y-2">
                  {p.features.map((f, i) => (
                    <li key={i} className="flex gap-2 text-sm text-slate-700">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </Reveal>
        </div>

        <Reveal inView>
          <Card className="p-6">
            <h2 className="eyebrow text-accent2-600">Deskripsi</h2>
            <div className="prose prose-sm prose-slate mt-4 max-w-none space-y-4 text-slate-700">
              {renderDescription(p.description)}
            </div>
          </Card>
        </Reveal>
      </div>
    </>
  );
}

ProductDetailPage.getLayout = withDashboardLayout("Detail Produk");
