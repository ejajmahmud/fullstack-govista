import { useEffect, useState } from "react";
import { Receipt, Wallet, Landmark, TicketPercent, TrendingUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { DateRangePicker, defaultRange } from "@/components/admin/DateRangePicker";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

type Row = {
  id: string;
  purchaseNo: string;
  paidAt: string;
  status: string;
  paymentMethod: string;
  buyerName: string;
  agentName: string | null;
  coordinatorName: string | null;
  packageName: string;
  packageType: string;
  originalPrice: number;
  voucherCode: string | null;
  discountPct: number;
  discount: number;
  gross: number;
  ppnPct: number;
  ppn: number;
  nett: number;
};

type Data = {
  scope: "all" | "downline" | "own";
  summary: { count: number; gross: number; ppn: number; discount: number; nett: number };
  rows: Row[];
};

const idr = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);
const dateFmt = (iso: string) =>
  new Date(iso).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });

export function TransactionsReport({ title, subtitle }: { title: string; subtitle: string }) {
  const [range, setRange] = useState(defaultRange);
  const [data, setData] = useState<Data | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);

  useEffect(() => {
    setData(null);
    const params = new URLSearchParams({ from: range.from, to: range.to });
    fetch(`/api/reports/transactions?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => setData(j.ok ? j.data : null))
      .catch(() => setData(null));
  }, [range]);

  const showAgent = data?.scope !== "own";
  const showCoordinator = data?.scope === "all";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-navy-900">{title}</h1>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>

      <div className="clay-sm p-4">
        <DateRangePicker from={range.from} to={range.to} onChange={setRange} />
      </div>

      {data === null ? (
        <Skeleton className="h-96 w-full rounded-2xl" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat label="Transaksi" value={String(data.summary.count)} icon={Receipt} tone="navy" />
            <Stat label="Penjualan (gross)" value={idr(data.summary.gross)} icon={Wallet} tone="navy" />
            <Stat label="PPN (terkandung)" value={idr(data.summary.ppn)} icon={Landmark} tone="amber" />
            <Stat label="Diskon voucher" value={idr(data.summary.discount)} icon={TicketPercent} tone="amber" />
            <Stat label="Nett" value={idr(data.summary.nett)} icon={TrendingUp} tone="emerald" />
          </div>

          <Card variant="glass" className="overflow-x-auto p-0">
            {data.rows.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">Belum ada transaksi lunas pada rentang ini.</p>
            ) : (
              <table className="w-full min-w-[760px] text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Pembeli</th>
                    <th className="px-4 py-3">Paket</th>
                    {showAgent && <th className="px-4 py-3">Agent</th>}
                    {showCoordinator && <th className="px-4 py-3">Koordinator</th>}
                    <th className="px-4 py-3 text-right">Gross</th>
                    <th className="px-4 py-3 text-right">Nett</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setDetail(r)}
                      className="cursor-pointer border-t border-white/60 transition hover:bg-white/70"
                    >
                      <td className="px-4 py-3 text-slate-500">{dateFmt(r.paidAt)}</td>
                      <td className="px-4 py-3">{r.buyerName}</td>
                      <td className="px-4 py-3">{r.packageName}</td>
                      {showAgent && <td className="px-4 py-3 text-slate-600">{r.agentName ?? "Direct"}</td>}
                      {showCoordinator && <td className="px-4 py-3 text-slate-600">{r.coordinatorName ?? "—"}</td>}
                      <td className="px-4 py-3 text-right tabular-nums">{idr(r.gross)}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-navy-900">{idr(r.nett)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          <p className="text-xs text-slate-400">Klik baris untuk rincian harga, PPN, dan potongan.</p>
        </>
      )}

      <Dialog open={detail !== null} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rincian transaksi</DialogTitle>
            <DialogDescription>
              {detail && (
                <>
                  {detail.purchaseNo} · {dateFmt(detail.paidAt)}
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium text-navy-900">{detail.packageName}</span>
                <Badge variant="neutral">{detail.packageType}</Badge>
              </div>

              <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
                <DetailRow label="Harga paket" value={idr(detail.originalPrice)} />
                {detail.discount > 0 && (
                  <DetailRow
                    label={`Diskon voucher${detail.voucherCode ? ` (${detail.voucherCode}, ${detail.discountPct}%)` : ""}`}
                    value={`− ${idr(detail.discount)}`}
                    tone="amber"
                  />
                )}
                <DetailRow label="Total dibayar (gross)" value={idr(detail.gross)} bold />
                <div className="my-1 border-t border-slate-200" />
                <DetailRow label={`PPN ${detail.ppnPct}% (terkandung)`} value={`− ${idr(detail.ppn)}`} tone="amber" />
                <DetailRow label="Nett perusahaan" value={idr(detail.nett)} bold tone="emerald" />
              </div>

              <div className="space-y-1.5 text-xs text-slate-600">
                <DetailRow label="Pembeli" value={detail.buyerName} small />
                {detail.agentName !== null && <DetailRow label="Agent" value={detail.agentName ?? "Direct"} small />}
                {detail.coordinatorName !== null && (
                  <DetailRow label="Koordinator" value={detail.coordinatorName ?? "—"} small />
                )}
                <DetailRow label="Metode bayar" value={detail.paymentMethod} small />
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  icon: typeof Receipt;
  tone: "navy" | "amber" | "emerald";
}) {
  const text = tone === "emerald" ? "text-emerald-700" : tone === "amber" ? "text-amber-700" : "text-slate-400";
  return (
    <Card variant="glass" className="p-4">
      <div className="flex items-center justify-between">
        <p className="text-[11px] uppercase tracking-wide text-slate-400">{label}</p>
        <Icon className={`h-4 w-4 ${text}`} />
      </div>
      <p className="mt-2 text-lg font-semibold tabular-nums text-navy-900">{value}</p>
    </Card>
  );
}

function DetailRow({
  label,
  value,
  bold,
  small,
  tone,
}: {
  label: string;
  value: string;
  bold?: boolean;
  small?: boolean;
  tone?: "amber" | "emerald";
}) {
  const valueColor = tone === "emerald" ? "text-emerald-700" : tone === "amber" ? "text-amber-700" : "text-slate-900";
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={small ? "text-slate-500" : "text-slate-600"}>{label}</span>
      <span className={`tabular-nums ${bold ? "font-bold" : "font-medium"} ${valueColor}`}>{value}</span>
    </div>
  );
}
