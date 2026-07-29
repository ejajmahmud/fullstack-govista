import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Reveal } from "@/components/ui/Reveal";
import { ImageOff, ExternalLink, Lock } from "lucide-react";
import type { UserRole } from "@/lib/db/types";

type BrokerWithLinks = {
  broker: {
    id: string;
    name: string;
    code: string;
    description?: string | null;
    logoKey?: string | null;
    websiteUrl?: string | null;
  };
  links: Array<{ id: string; label: string; ibCode: string; packageId: string | null }>;
};

type Props = { email: string; name: string; role: UserRole };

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
    },
  };
};

export default function BrokersPage() {
  const [items, setItems] = useState<BrokerWithLinks[] | null>(null);
  const [gated, setGated] = useState(false);

  useEffect(() => {
    fetch("/api/brokers")
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) {
          setItems(j.data.items);
          setGated(j.data.gated);
        } else {
          setItems([]);
        }
      });
  }, []);

  return (
    <>
      <div className="mx-auto max-w-5xl space-y-6">
        <Reveal>
          <div>
            <p className="eyebrow">Pialang</p>
            <h2 className="mt-1 text-display-sm text-navy-900">Pialang Partner</h2>
            <p className="mt-2 text-sm text-slate-500">
              Daftar broker partner govista. Klik link untuk membuka akun trading dengan kode IB
              kami.
            </p>
          </div>
        </Reveal>

        {gated && (
          <Reveal index={1}>
            <div className="clay-sm flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              <Lock className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-medium">Akses terkunci</p>
                <p className="mt-1">
                  Daftar pialang tersedia setelah pembelian paket pertama Anda.{" "}
                  <Link href="/dashboard/products" className="font-medium underline">
                    Lihat katalog
                  </Link>
                  .
                </p>
              </div>
            </div>
          </Reveal>
        )}

        {items === null ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-40 w-full" />
            ))}
          </div>
        ) : items.length === 0 && !gated ? (
          <div className="clay-sm rounded-2xl border border-dashed border-zinc-200 bg-white p-12 text-center text-sm text-slate-500">
            Belum ada broker partner aktif.
          </div>
        ) : (
          !gated && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {items.map((item, i) => (
                <Reveal key={item.broker.id} index={i} inView>
                  <BrokerCard item={item} />
                </Reveal>
              ))}
            </div>
          )
        )}
      </div>
    </>
  );
}

BrokersPage.getLayout = withDashboardLayout("Pialang");

function BrokerCard({ item }: { item: BrokerWithLinks }) {
  return (
    <Card variant="glass" interactive className="clay-press h-full overflow-hidden rounded-3xl">
      <div className="flex items-center gap-4 border-b border-zinc-100 p-4 sm:p-5">
        <div className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-zinc-200 bg-white/70">
          {item.broker.logoKey ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/files/${item.broker.logoKey}`}
              alt={item.broker.name}
              className="h-full w-full object-contain"
            />
          ) : (
            <ImageOff className="h-6 w-6 text-slate-300" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold text-navy-900">{item.broker.name}</p>
          {item.broker.websiteUrl && (
            <a
              href={item.broker.websiteUrl}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-accent2-600 hover:underline"
            >
              {item.broker.websiteUrl.replace(/^https?:\/\//, "")}
            </a>
          )}
        </div>
      </div>

      {item.broker.description && (
        <p className="px-4 py-3 text-sm text-slate-600 sm:px-5">{item.broker.description}</p>
      )}

      {item.links.length === 0 ? (
        <div className="border-t border-zinc-100 px-4 py-3 text-sm text-slate-400 sm:px-5">
          Belum ada link aktif.
        </div>
      ) : (
        <div className="space-y-2 border-t border-zinc-100 p-4 sm:p-5">
          {item.links.map((l) => (
            <a
              key={l.id}
              href={`/api/brokers/click?linkId=${l.id}`}
              target="_blank"
              rel="noreferrer noopener"
            >
              <Button variant="outline" className="w-full justify-between rounded-xl">
                <span>{l.label}</span>
                <ExternalLink className="h-4 w-4" />
              </Button>
            </a>
          ))}
        </div>
      )}
    </Card>
  );
}
