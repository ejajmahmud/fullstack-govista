import type { GetServerSideProps } from "next";
import { requireLiveStatus } from "@/lib/auth/requireLiveStatus";
import { withDashboardLayout } from "@/lib/withDashboardLayout";
import { Card } from "@/components/ui/card";
import { Reveal } from "@/components/ui/Reveal";
import { MarketLine } from "@/components/brand/MarketLine";
import { TradingViewWidget } from "@/components/market/TradingViewWidget";
import { Info } from "lucide-react";
import type { UserRole } from "@/lib/db/types";

type Props = { email: string; name: string; role: UserRole };

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const result = await requireLiveStatus(ctx, "dashboard.read");
  if ("redirect" in result) return result;
  // Client-only feature — admins are bounced to their console.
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

const TICKER_CONFIG = {
  symbols: [
    { proName: "FX:EURUSD", title: "EUR/USD" },
    { proName: "FX:GBPUSD", title: "GBP/USD" },
    { proName: "FX:USDJPY", title: "USD/JPY" },
    { proName: "OANDA:XAUUSD", title: "Emas" },
    { proName: "TVC:USOIL", title: "Minyak WTI" },
    { proName: "FOREXCOM:SPXUSD", title: "S&P 500" },
    { proName: "BINANCE:BTCUSDT", title: "Bitcoin" },
  ],
  showSymbolLogo: true,
  isTransparent: true,
  displayMode: "adaptive",
  colorTheme: "light",
  locale: "id",
};

const CHART_CONFIG = {
  autosize: true,
  symbol: "OANDA:XAUUSD",
  interval: "60",
  timezone: "Asia/Jakarta",
  theme: "light",
  style: "1",
  locale: "id",
  enable_publishing: false,
  allow_symbol_change: true,
  withdateranges: true,
  hide_side_toolbar: true,
  backgroundColor: "rgba(255,255,255,0)",
  gridColor: "rgba(15,23,42,0.06)",
  support_host: "https://www.tradingview.com",
};

const OVERVIEW_CONFIG = {
  colorTheme: "light",
  dateRange: "12M",
  showChart: true,
  locale: "id",
  isTransparent: true,
  showSymbolLogo: true,
  width: "100%",
  height: "100%",
  tabs: [
    {
      title: "Forex",
      symbols: [
        { s: "FX:EURUSD", d: "EUR/USD" },
        { s: "FX:GBPUSD", d: "GBP/USD" },
        { s: "FX:USDJPY", d: "USD/JPY" },
        { s: "FX:AUDUSD", d: "AUD/USD" },
      ],
    },
    {
      title: "Komoditas",
      symbols: [
        { s: "OANDA:XAUUSD", d: "Emas" },
        { s: "OANDA:XAGUSD", d: "Perak" },
        { s: "TVC:USOIL", d: "Minyak WTI" },
      ],
    },
    {
      title: "Indeks",
      symbols: [
        { s: "FOREXCOM:SPXUSD", d: "S&P 500" },
        { s: "FOREXCOM:NSXUSD", d: "Nasdaq 100" },
        { s: "FOREXCOM:DJI", d: "Dow 30" },
      ],
    },
    {
      title: "Kripto",
      symbols: [
        { s: "BINANCE:BTCUSDT", d: "Bitcoin" },
        { s: "BINANCE:ETHUSDT", d: "Ethereum" },
      ],
    },
  ],
};

const CALENDAR_CONFIG = {
  colorTheme: "light",
  isTransparent: true,
  locale: "id",
  countryFilter: "id,us,eu,gb,jp,cn,au",
  importanceFilter: "0,1",
  width: "100%",
  height: "100%",
};

export default function MarketPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
        <Reveal>
          <div className="relative overflow-hidden rounded-2xl">
            <p className="eyebrow">Market</p>
            <h2 className="mt-2 text-display-sm font-bold text-navy-900">
              Pantau pergerakan pasar global
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">
              Grafik real-time, watchlist multi-aset, dan kalender ekonomi untuk membantu kamu
              membaca kondisi pasar sebelum mengambil keputusan.
            </p>
            <MarketLine
              variant="navy"
              area={false}
              className="pointer-events-none absolute -right-6 -top-2 hidden h-16 w-64 opacity-40 sm:block"
            />
          </div>
        </Reveal>

        {/* Ticker tape */}
        <Reveal index={1}>
          <Card variant="glass" className="overflow-hidden p-0">
            <TradingViewWidget src="embed-widget-ticker-tape.js" config={TICKER_CONFIG} height={78} />
          </Card>
        </Reveal>

        {/* Chart + watchlist */}
        <div className="grid gap-6 lg:grid-cols-3">
          <Reveal index={2} className="lg:col-span-2">
            <Card variant="glass" className="overflow-hidden p-1.5">
              <TradingViewWidget src="embed-widget-advanced-chart.js" config={CHART_CONFIG} height={520} />
            </Card>
          </Reveal>
          <Reveal index={3}>
            <Card variant="glass" className="h-full overflow-hidden p-1.5">
              <TradingViewWidget src="embed-widget-market-overview.js" config={OVERVIEW_CONFIG} height={520} />
            </Card>
          </Reveal>
        </div>

        {/* Economic calendar */}
        <Reveal index={4}>
          <Card variant="glass" className="overflow-hidden p-1.5">
            <div className="px-3 pb-1 pt-2">
              <p className="eyebrow">Agenda</p>
              <h3 className="mt-1 text-sm font-semibold text-navy-900">Kalender ekonomi</h3>
            </div>
            <TradingViewWidget src="embed-widget-events.js" config={CALENDAR_CONFIG} height={460} />
          </Card>
        </Reveal>

        {/* Compliance disclaimer */}
        <Reveal index={5}>
          <Card variant="glass" className="flex items-start gap-2.5 px-4 py-3 text-xs text-slate-500">
            <span className="clay-navy mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-2xl">
              <Info className="h-3.5 w-3.5 text-white" />
            </span>
            <p>
              Data pasar disediakan oleh TradingView. Informasi pada halaman ini bersifat
              pemantauan dan edukasi, bukan rekomendasi, ajakan, atau jaminan untuk bertransaksi.
              Setiap keputusan investasi sepenuhnya menjadi tanggung jawab Anda. PT Vistamaju
              Penasihat Berjangka.
            </p>
          </Card>
        </Reveal>
    </div>
  );
}

MarketPage.getLayout = withDashboardLayout("Market");
