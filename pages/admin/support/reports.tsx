import { useEffect, useState } from "react";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { PageGuards } from "@/lib/auth/pageGuards";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { StatBlock } from "@/components/ui/stat";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Star, Timer, Ticket, CheckCircle2, Users } from "lucide-react";
import {
  SUPPORT_TICKET_STATUSES,
  SUPPORT_TICKET_CATEGORIES,
  type SupportTicketStatus,
  type SupportTicketCategory,
} from "@/lib/db/types";

type CsRow = {
  csId: string;
  name: string;
  email: string;
  assigned: number;
  resolved: number;
  resolutionRate: number | null;
  avgFirstResponseMin: number | null;
  avgResolutionHours: number | null;
  slaHitRate: number | null;
  csatAvg: number | null;
  csatCount: number;
  openBacklog: number;
};

type Report = {
  totalTickets: number;
  averageCsat: number | null;
  csatCount: number;
  byStatus: Record<SupportTicketStatus, number>;
  byCategory: Record<SupportTicketCategory, number>;
  firstResponse: { measured: number; withinSla: number; hitRate: number | null };
  cs: CsRow[];
};

type Props = { email: string; name: string };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const r = await PageGuards.requirePermission(ctx, "tickets.handle");
  if (!r.allowed) return { redirect: r.redirect };
  return { props: { email: r.viewer.email, name: r.viewer.fullName } };
};

const STATUS_LABEL: Record<SupportTicketStatus, string> = {
  bot: "Bot",
  open: "Terbuka",
  pending: "Menunggu",
  resolved: "Selesai",
  closed: "Ditutup",
};

const CATEGORY_LABEL: Record<SupportTicketCategory, string> = {
  akun_login: "Akun & Login",
  pembayaran: "Pembayaran",
  kyc: "KYC & Verifikasi",
  langganan_produk: "Langganan & Produk",
  lainnya: "Lainnya",
};

export default function SupportReportsPage() {
  const [data, setData] = useState<Report | null>(null);

  useEffect(() => {
    let aborted = false;
    fetch("/api/admin/support/reports")
      .then((r) => r.json())
      .then((j) => {
        if (!aborted) setData(j.ok ? j.data : null);
      })
      .catch(() => {});
    return () => {
      aborted = true;
    };
  }, []);

  return (
    <>
      <div className="mx-auto max-w-5xl space-y-6">
        <Link href="/admin/support" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" /> Kembali
        </Link>

        <div>
          <p className="eyebrow">Support · Laporan</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-navy-900">Laporan dukungan</h2>
          <p className="mt-1 text-sm text-slate-500">Ringkasan CSAT, SLA respons pertama, dan sebaran tiket.</p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatBlock
            label="Total tiket"
            icon={<Ticket className="h-4 w-4" />}
            value={data === null ? <Skeleton className="h-8 w-16" /> : data.totalTickets}
          />
          <StatBlock
            label="Tingkat penyelesaian"
            tone="success"
            icon={<CheckCircle2 className="h-4 w-4" />}
            value={
              data === null ? (
                <Skeleton className="h-8 w-16" />
              ) : data.totalTickets === 0 ? (
                "—"
              ) : (
                `${Math.round(((data.byStatus.resolved + data.byStatus.closed) / data.totalTickets) * 1000) / 10}%`
              )
            }
            hint={data ? `${data.byStatus.resolved + data.byStatus.closed}/${data.totalTickets} selesai` : undefined}
          />
          <StatBlock
            label="Rata-rata CSAT"
            tone="success"
            icon={<Star className="h-4 w-4" />}
            value={
              data === null ? (
                <Skeleton className="h-8 w-16" />
              ) : data.averageCsat === null ? (
                "—"
              ) : (
                data.averageCsat.toFixed(2)
              )
            }
            hint={data ? `${data.csatCount} penilaian` : undefined}
          />
          <StatBlock
            label="SLA respons pertama"
            tone="info"
            icon={<Timer className="h-4 w-4" />}
            value={
              data === null ? (
                <Skeleton className="h-8 w-16" />
              ) : data.firstResponse.hitRate === null ? (
                "—"
              ) : (
                `${data.firstResponse.hitRate}%`
              )
            }
            hint={data ? `${data.firstResponse.withinSla}/${data.firstResponse.measured} tepat waktu` : undefined}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="clay-sm overflow-hidden">
            <div className="border-b border-slate-100 p-4">
              <h3 className="text-base font-semibold text-navy-900">Tiket per status</h3>
            </div>
            {data === null ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-9 w-full" />
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-slate-100">
                    {SUPPORT_TICKET_STATUSES.map((s) => (
                      <tr key={s} className="hover:bg-slate-50">
                        <td className="p-3 text-slate-700">{STATUS_LABEL[s]}</td>
                        <td className="p-3 text-right font-mono tabular-nums text-navy-900">{data.byStatus[s]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="clay-sm overflow-hidden">
            <div className="border-b border-slate-100 p-4">
              <h3 className="text-base font-semibold text-navy-900">Tiket per kategori</h3>
            </div>
            {data === null ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-9 w-full" />
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-slate-100">
                    {SUPPORT_TICKET_CATEGORIES.map((c) => (
                      <tr key={c} className="hover:bg-slate-50">
                        <td className="p-3 text-slate-700">{CATEGORY_LABEL[c]}</td>
                        <td className="p-3 text-right font-mono tabular-nums text-navy-900">{data.byCategory[c]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="clay-sm overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-100 p-4">
            <Users className="h-4 w-4 text-slate-400" />
            <h3 className="text-base font-semibold text-navy-900">Kinerja per CS</h3>
          </div>
          {data === null ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : data.cs.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">
              Belum ada tiket yang ditangani CS (belum ada tiket yang di-assign ke staf).
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="p-3">CS</th>
                    <th className="p-3 text-right">Ditangani</th>
                    <th className="p-3 text-right">Selesai</th>
                    <th className="p-3 text-right">Rate</th>
                    <th className="p-3 text-right">Resp. pertama</th>
                    <th className="p-3 text-right">Waktu selesai</th>
                    <th className="p-3 text-right">SLA</th>
                    <th className="p-3 text-right">CSAT</th>
                    <th className="p-3 text-right">Backlog</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.cs.map((c) => (
                    <tr key={c.csId} className="hover:bg-slate-50">
                      <td className="p-3">
                        <div className="font-medium text-navy-900">{c.name}</div>
                        <div className="text-xs text-slate-400">{c.email}</div>
                      </td>
                      <td className="p-3 text-right tabular-nums">{c.assigned}</td>
                      <td className="p-3 text-right tabular-nums">{c.resolved}</td>
                      <td className="p-3 text-right font-medium tabular-nums text-navy-900">
                        {c.resolutionRate === null ? "—" : `${c.resolutionRate}%`}
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {c.avgFirstResponseMin === null ? "—" : `${c.avgFirstResponseMin} mnt`}
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {c.avgResolutionHours === null ? "—" : `${c.avgResolutionHours} jam`}
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {c.slaHitRate === null ? "—" : `${c.slaHitRate}%`}
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {c.csatAvg === null ? (
                          "—"
                        ) : (
                          <span className="inline-flex items-center gap-0.5">
                            <Star className="h-3 w-3 text-amber-500" />
                            {c.csatAvg.toFixed(2)}
                            <span className="ml-0.5 text-xs text-slate-400">({c.csatCount})</span>
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right tabular-nums">{c.openBacklog}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="border-t border-slate-100 p-3 text-[11px] leading-relaxed text-slate-400">
            Rate = tiket selesai ÷ ditangani · Resp. pertama = rata-rata waktu balasan pertama · SLA = % respons pertama tepat waktu · Backlog = tiket aktif (bot/terbuka/menunggu).
          </p>
        </div>
      </div>
    </>
  );
}

SupportReportsPage.getLayout = withDashboardLayout("Laporan dukungan");
