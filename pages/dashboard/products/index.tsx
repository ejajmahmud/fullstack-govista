import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal } from "@/components/ui/Reveal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { MarketLine } from "@/components/brand/MarketLine";
import { ImageOff, Lock, IdCard } from "lucide-react";
import { cn } from "@/lib/utils";
import { PACKAGE_TYPES, type PackageType, type UserRole } from "@/lib/db/types";

type Item = {
  id: string;
  name: string;
  type: PackageType;
  price: number;
  durationDays: number;
  imageKey: string | null;
  responsiblePerson: { name: string; licenseNumber: string } | null;
};

type Props = { email: string; name: string; role: UserRole; canPurchase: boolean };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await requireLiveStatus(ctx, "dashboard.read");
  if ("redirect" in result) return result;
  if (result.user.role === "super_admin") {
    return { redirect: { destination: "/admin", permanent: false } };
  }
  return {
    props: {
      email: result.user.email,
      name: result.user.name,
      role: result.user.role,
      canPurchase: result.user.status === "active",
    },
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

export default function ProductCatalogPage(props: Props) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [typeFilter, setTypeFilter] = useState<PackageType | "all">("all");

  useEffect(() => {
    setItems(null);
    const params = new URLSearchParams();
    if (typeFilter !== "all") params.set("type", typeFilter);
    let aborted = false;
    fetch(`/api/products?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => {
        if (aborted) return;
        setItems(j.ok ? j.data.items : []);
      });
    return () => {
      aborted = true;
    };
  }, [typeFilter]);

  return (
    <>
      <div className="mx-auto max-w-6xl space-y-6">
        <Reveal>
          <div className="relative overflow-hidden">
            <p className="eyebrow text-accent2-600">Katalog layanan</p>
            <h2 className="mt-1 text-display-sm text-navy-900">Katalog paket</h2>
            <p className="mt-2 max-w-xl text-sm text-slate-500">
              Pilih paket layanan yang sesuai dengan kebutuhan Anda.
            </p>
            <MarketLine
              aria-hidden
              className="pointer-events-none absolute -right-6 top-0 hidden h-20 w-64 opacity-70 sm:block"
            />
          </div>
        </Reveal>

        {!props.canPurchase && (
          <Reveal index={1}>
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-4 text-sm text-amber-900 shadow-e1">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                <span className="font-medium">Mode jelajah.</span> Anda dapat melihat detail paket,
                tetapi pembelian baru terbuka setelah verifikasi KYC disetujui admin.
              </p>
            </div>
          </Reveal>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTypeFilter("all")}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent2-400",
              typeFilter === "all"
                ? "border-accent2-600 bg-accent2-50 text-accent2-700 shadow-e1"
                : "border-zinc-200 bg-white text-slate-600 hover:bg-zinc-50"
            )}
          >
            Semua
          </button>
          {PACKAGE_TYPES.map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent2-400",
                typeFilter === t
                  ? "border-accent2-600 bg-accent2-50 text-accent2-700 shadow-e1"
                  : "border-zinc-200 bg-white text-slate-600 hover:bg-zinc-50"
              )}
            >
              {TYPE_LABEL[t]}
            </button>
          ))}
        </div>

        {items === null ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Card key={i} className="p-4">
                <Skeleton className="aspect-video w-full" />
                <Skeleton className="mt-4 h-5 w-3/4" />
                <Skeleton className="mt-2 h-4 w-1/2" />
                <Skeleton className="mt-3 h-9 w-full" />
              </Card>
            ))}
          </div>
        ) : items.length === 0 ? (
          <Card variant="muted" className="p-12 text-center text-sm text-slate-500">
            Belum ada paket pada kategori ini.
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((p, i) => (
              <Reveal key={p.id} index={i} inView>
                <Link
                  href={`/dashboard/products/${p.id}`}
                  className="group block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent2-400 focus-visible:ring-offset-2 rounded-2xl"
                >
                  <Card interactive className="flex h-full flex-col overflow-hidden rounded-2xl p-0">
                    <div className="relative aspect-video overflow-hidden bg-zinc-100">
                      {p.imageKey ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/files/${p.imageKey}`}
                          alt={p.name}
                          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.05]"
                        />
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center text-slate-300">
                          <ImageOff className="h-10 w-10" />
                        </div>
                      )}
                      <span
                        className={cn(
                          "absolute left-3 top-3 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset backdrop-blur-sm",
                          TYPE_BADGE[p.type]
                        )}
                      >
                        {TYPE_LABEL[p.type]}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col p-4">
                      <h3 className="line-clamp-2 text-sm font-semibold text-navy-900 transition-colors group-hover:text-accent2-700">
                        {p.name}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">{p.durationDays} hari</p>
                      {p.responsiblePerson && (
                        <div className="mt-2 flex items-start gap-1.5 text-[11px] leading-tight text-slate-500">
                          <IdCard className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="min-w-0">
                            <span className="block truncate text-slate-700">
                              {p.responsiblePerson.name}
                            </span>
                            <span className="block truncate font-mono text-slate-400">
                              {p.responsiblePerson.licenseNumber}
                            </span>
                          </span>
                        </div>
                      )}
                      <p className="mt-3 font-mono text-lg font-bold text-navy-900">
                        <AnimatedNumber value={p.price} prefix="Rp " />
                      </p>
                    </div>
                  </Card>
                </Link>
              </Reveal>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

ProductCatalogPage.getLayout = withDashboardLayout("Produk");
