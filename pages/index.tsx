import type { GetServerSideProps } from "next";
import Link from "next/link";
import Head from "next/head";
import { getServerSession } from "next-auth/next";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useReducedMotion,
} from "framer-motion";
import { authOptions } from "@/lib/auth/options";
import { UserStatusMachine } from "@/lib/status/machine";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { Logo } from "@/components/brand/Logo";
import { MarketLine } from "@/components/brand/MarketLine";
import {
  Aurora,
  Monogram,
  WaveDivider,
  Constellation,
  ConcentricArcs,
} from "@/components/brand/Ornaments";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/ui/Reveal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { PORTAL_URL } from "@/lib/referralLinks";
import {
  ShieldCheck,
  FileSignature,
  Activity,
  Share2,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  TrendingUp,
  Lock,
  Users,
  Award,
} from "lucide-react";

type Viewer = { portalUrl: string } | null;
type LandingProps = { viewer: Viewer };

export const getServerSideProps: GetServerSideProps<LandingProps> = async (ctx) => {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  let viewer: Viewer = null;
  if (session?.user) {
    const path =
      session.user.role === "user"
        ? UserStatusMachine.nextRoute(session.user.status)
        : PermissionMatrix.landingRoute(session.user.role);
    viewer = { portalUrl: `${PORTAL_URL}${path}` };
  }
  return { props: { viewer } };
};

export default function LandingPage({ viewer }: LandingProps) {
  return (
    <>
      <Head>
        <title>govista — Portal layanan klien Vistamaju Penasihat Berjangka</title>
        <meta
          name="description"
          content="Portal klien resmi PT Vistamaju Penasihat Berjangka. Profil risiko terukur, KYC terverifikasi, perjanjian e-meterai, signal & advisory CFD/futures dalam satu portal."
        />
      </Head>
      <div className="clay-bg min-h-screen text-navy-900">
        <Nav viewer={viewer} />
        <Hero viewer={viewer} />
        <Marquee />
        <StatsBand />
        <Features />
        <HowItWorks />
        <Audience viewer={viewer} />
        <WaveDivider className="h-14 w-full opacity-90" />
        <FinalCTA viewer={viewer} />
        <Footer />
      </div>
    </>
  );
}

/* ─────────────── Nav ─────────────── */
function Nav({ viewer }: { viewer: Viewer }) {
  return (
    <div className="sticky top-0 z-30 px-3 pt-3 sm:px-4 sm:pt-4">
      <nav className="clay-sm mx-auto flex h-14 max-w-6xl items-center justify-between rounded-2xl px-3 sm:px-5">
        <Link href="/" className="pl-1">
          <Logo size="md" />
        </Link>
        <div className="hidden items-center gap-7 text-sm text-slate-600 md:flex">
          <a href="#layanan" className="transition-colors hover:text-navy-900">
            Layanan
          </a>
          <a href="#cara-kerja" className="transition-colors hover:text-navy-900">
            Cara kerja
          </a>
          <a href="#audience" className="transition-colors hover:text-navy-900">
            Untuk siapa
          </a>
        </div>
        <div className="flex items-center gap-2">
          {viewer ? (
            <Button asChild variant="clay" size="sm">
              <Link href={viewer.portalUrl}>Menuju portal</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link href={`${PORTAL_URL}/login`}>Masuk</Link>
              </Button>
              <Button asChild variant="clay" size="sm">
                <Link href={`${PORTAL_URL}/register`}>Daftar</Link>
              </Button>
            </>
          )}
        </div>
      </nav>
    </div>
  );
}

/* ─────────────── Hero ─────────────── */
function Hero({ viewer }: { viewer: Viewer }) {
  return (
    <section className="relative overflow-hidden">
      <Aurora className="pointer-events-none absolute -top-24 left-0 h-[130%] w-full opacity-70" />
      <div aria-hidden className="market-grid pointer-events-none absolute inset-0 opacity-40" />
      <ConcentricArcs className="pointer-events-none absolute bottom-0 left-0 hidden h-56 w-56 text-accent2-600 opacity-70 lg:block" />

      <div className="relative mx-auto grid max-w-6xl gap-12 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-[1.04fr_1fr] lg:gap-14 lg:pb-24 lg:pt-20">
        <div className="flex flex-col justify-center">
          <Reveal index={0}>
            <div className="clay-sm inline-flex items-center gap-2 self-start rounded-full px-3.5 py-1.5 text-xs font-medium text-navy-700">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 motion-safe:animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              Penasihat berjangka profesional
            </div>
          </Reveal>

          <Reveal index={1}>
            <h1 className="mt-6 text-balance text-display-xl text-navy-900">
              Portal advisory yang seimbang antara{" "}
              <span className="bg-gradient-to-r from-accent2-600 via-accent2-500 to-accent2-400 bg-clip-text text-transparent">
                kepatuhan
              </span>{" "}
              dan kemudahan klien.
            </h1>
          </Reveal>

          <Reveal index={2}>
            <p className="mt-5 max-w-xl text-balance text-[15px] leading-relaxed text-slate-600 sm:text-base">
              govista menggabungkan kuesioner profil risiko, KYC terverifikasi,
              perjanjian e-meterai, hingga akses signal &amp; advisory CFD/futures —
              semua dalam satu portal yang dirancang untuk pemilik perusahaan, broker,
              dan Introducing Broker.
            </p>
          </Reveal>

          <Reveal index={3}>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {viewer ? (
                <Button asChild size="lg" variant="clay">
                  <Link href={viewer.portalUrl}>
                    Masuk ke portal
                    <ArrowRight className="ml-1 h-4 w-4" />
                  </Link>
                </Button>
              ) : (
                <>
                  <Button asChild size="lg" variant="clay">
                    <Link href={`${PORTAL_URL}/register`}>
                      Mulai sekarang
                      <ArrowRight className="ml-1 h-4 w-4" />
                    </Link>
                  </Button>
                  <Button asChild size="lg" variant="outline" className="rounded-2xl">
                    <Link href={`${PORTAL_URL}/login`}>Masuk ke portal</Link>
                  </Button>
                </>
              )}
            </div>
          </Reveal>

          <Reveal index={4}>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500">
              {["Onboarding 1×24 jam", "E-meterai resmi", "Integrasi WhatsApp"].map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  {t}
                </span>
              ))}
            </div>
          </Reveal>
        </div>

        <div className="flex items-center justify-center">
          <HeroTiltCard />
        </div>
      </div>
    </section>
  );
}

function HeroTiltCard() {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const rotateX = useSpring(useTransform(my, [0, 1], [8, -8]), { stiffness: 200, damping: 18 });
  const rotateY = useSpring(useTransform(mx, [0, 1], [-10, 10]), { stiffness: 200, damping: 18 });

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduce) return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width);
    my.set((e.clientY - r.top) / r.height);
  };
  const onLeave = () => {
    mx.set(0.5);
    my.set(0.5);
  };

  return (
    <div className="relative" style={{ perspective: 1000 }}>
      <div
        aria-hidden
        className="clay-blob clay-accent absolute -right-6 -top-6 h-24 w-24 opacity-30 blur-md"
      />
      <motion.div
        onMouseMove={onMove}
        onMouseLeave={onLeave}
        style={reduce ? undefined : { rotateX, rotateY, transformStyle: "preserve-3d" }}
        className="clay relative w-full max-w-md p-5"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-400" />
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
          </div>
          <span className="font-mono text-[10px] text-slate-400">/dashboard</span>
        </div>

        <div className="mt-4">
          <p className="eyebrow text-slate-400">Selamat datang</p>
          <p className="mt-1 text-xl font-semibold tracking-[-0.01em] text-navy-900">
            Status: aktif
          </p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="clay-sm rounded-xl p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Profil risiko</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-navy-900">Moderate</p>
          </div>
          <div className="clay-accent rounded-xl p-3">
            <p className="text-[10px] uppercase tracking-wide text-white/70">Langganan</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-white">
              <AnimatedNumber value={2} /> aktif
            </p>
          </div>
        </div>

        <div className="clay-navy mt-3 rounded-xl px-3.5 py-3">
          <div className="flex items-center gap-2 text-xs">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-300" />
            <span className="font-semibold text-white">BUY XAU/USD</span>
            <span className="ml-auto rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200">
              H4
            </span>
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-2 font-mono text-[10px]">
            <MiniSignal label="Entry" value="2,415.0" tone="white" />
            <MiniSignal label="SL" value="2,402.5" tone="rose" />
            <MiniSignal label="TP" value="2,432.0" tone="emerald" />
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between rounded-xl bg-navy-50/80 px-3 py-2 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3 w-3 text-slate-400" />
            E-meterai &amp; e-sign aktif
          </span>
          <span className="font-mono text-[10px] text-slate-400">PRIVY</span>
        </div>
      </motion.div>
    </div>
  );
}

function MiniSignal({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "emerald" | "rose" | "white";
}) {
  return (
    <div>
      <p className="text-navy-300">{label}</p>
      <p
        className={
          "font-semibold " +
          (tone === "rose"
            ? "text-rose-300"
            : tone === "emerald"
            ? "text-emerald-300"
            : "text-white")
        }
      >
        {value}
      </p>
    </div>
  );
}

/* ─────────────── Instrument marquee ─────────────── */
function Marquee() {
  const items = [
    { s: "EUR/USD", d: "+0.42%", up: true },
    { s: "XAU/USD", d: "+1.18%", up: true },
    { s: "GBP/USD", d: "-0.21%", up: false },
    { s: "USD/JPY", d: "+0.36%", up: true },
    { s: "WTI OIL", d: "-0.74%", up: false },
    { s: "S&P 500", d: "+0.55%", up: true },
    { s: "BTC/USD", d: "+2.31%", up: true },
    { s: "USD/IDR", d: "-0.12%", up: false },
  ];
  const row = [...items, ...items];
  return (
    <div className="relative overflow-hidden py-4">
      <div className="flex w-max gap-3 motion-safe:animate-marquee-x">
        {row.map((it, i) => (
          <div
            key={i}
            className="clay-sm inline-flex items-center gap-2.5 rounded-full px-4 py-2 text-sm"
          >
            <span className="font-mono font-semibold text-navy-900">{it.s}</span>
            <span
              className={
                "inline-flex items-center gap-1 font-mono text-xs " +
                (it.up ? "text-emerald-600" : "text-rose-600")
              }
            >
              <TrendingUp className={"h-3 w-3 " + (it.up ? "" : "rotate-180")} />
              {it.d}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─────────────── Stats band ─────────────── */
function StatsBand() {
  const stats = [
    { value: 16, suffix: "", label: "Pertanyaan profil risiko" },
    { value: 24, suffix: " jam", label: "Verifikasi KYC maksimal" },
    { value: 100, suffix: "%", label: "Perjanjian e-meterai resmi" },
    { value: 3, suffix: "", label: "Peran: Klien · IB · Broker" },
  ];
  return (
    <section className="px-4 py-10 sm:px-6 lg:py-14">
      <Reveal inView className="clay-navy mx-auto max-w-6xl overflow-hidden p-8 sm:p-10">
        <div className="grid grid-cols-2 gap-8 lg:grid-cols-4">
          {stats.map((s, i) => (
            <Reveal key={s.label} index={i} inView>
              <div>
                <p className="font-mono text-4xl font-bold tracking-tight text-white">
                  <AnimatedNumber value={s.value} suffix={s.suffix} />
                </p>
                <p className="mt-2 text-sm leading-snug text-navy-200">{s.label}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </Reveal>
    </section>
  );
}

/* ─────────────── Features — Bento ─────────────── */
function Features() {
  return (
    <section id="layanan" className="px-4 py-16 sm:px-6 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <Reveal inView className="max-w-2xl">
          <p className="eyebrow">Layanan</p>
          <h2 className="mt-3 text-display-lg text-navy-900">
            Satu portal untuk seluruh siklus advisory klien.
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-slate-600">
            Dari pendaftaran hingga payout — semua proses operasional yang dulu tersebar di
            banyak aplikasi, kini terintegrasi rapi.
          </p>
        </Reveal>

        <div className="mt-10 grid auto-rows-[minmax(0,1fr)] grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {/* Featured — big */}
          <Reveal inView index={0} className="lg:col-span-3 lg:row-span-2">
            <FeatureBig />
          </Reveal>

          <Reveal inView index={1} className="lg:col-span-3">
            <FeatureCard
              icon={<Activity className="h-5 w-5" />}
              title="Profil risiko terukur"
              body="Kuesioner 16 pertanyaan dengan skor kategori conservative, moderate, atau aggressive untuk menyesuaikan paket."
            />
          </Reveal>
          <Reveal inView index={2} className="lg:col-span-3">
            <FeatureCard
              icon={<ShieldCheck className="h-5 w-5" />}
              title="KYC terintegrasi"
              body="Upload KTP & selfie, verifikasi admin 1×24 jam kerja, dengan re-upload otomatis bila ditolak."
            />
          </Reveal>

          <Reveal inView index={3} className="lg:col-span-2">
            <FeatureCard
              icon={<FileSignature className="h-5 w-5" />}
              title="Perjanjian e-meterai"
              body="Tanda tangan elektronik sah secara hukum lewat penyedia e-sig terdaftar."
            />
          </Reveal>
          <Reveal inView index={4} className="lg:col-span-2">
            <FeatureCard
              icon={<Share2 className="h-5 w-5" />}
              title="IB & afiliasi"
              body="Referral untuk Introducing Broker dengan tracking komisi otomatis & payout via VA."
            />
          </Reveal>
          <Reveal inView index={5} className="lg:col-span-2">
            <FeatureCard
              icon={<TrendingUp className="h-5 w-5" />}
              title="Performance fee transparan"
              body="High-Watermark calculation. Invoice + tax (PPN/PPh) di-generate otomatis tiap periode."
            />
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function FeatureBig() {
  return (
    <div className="clay clay-press group flex h-full flex-col justify-between p-7">
      <div>
        <span className="clay-accent inline-flex h-12 w-12 items-center justify-center rounded-2xl">
          <Sparkles className="h-6 w-6" />
        </span>
        <h3 className="mt-5 text-2xl font-semibold tracking-[-0.015em] text-navy-900">
          Signal &amp; advisory CFD/futures
        </h3>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600">
          Akses paket signal lengkap dengan entry, stop loss, take profit, dan catatan analisa —
          dikurasi tim Vistamaju dan terkirim ke portal &amp; WhatsApp Anda.
        </p>
      </div>
      <div className="clay-navy mt-6 rounded-2xl p-4">
        <div className="flex items-center gap-2 text-xs">
          <TrendingUp className="h-3.5 w-3.5 text-emerald-300" />
          <span className="font-semibold text-white">BUY XAU/USD</span>
          <span className="ml-auto rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200">
            H4 · aktif
          </span>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-3 font-mono text-xs">
          <MiniSignal label="Entry" value="2,415.0" tone="white" />
          <MiniSignal label="SL" value="2,402.5" tone="rose" />
          <MiniSignal label="TP" value="2,432.0" tone="emerald" />
        </div>
      </div>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="clay clay-press group flex h-full flex-col p-6">
      <span className="clay-accent inline-flex h-11 w-11 items-center justify-center rounded-2xl">
        {icon}
      </span>
      <h3 className="mt-4 text-base font-semibold tracking-[-0.01em] text-navy-900">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{body}</p>
    </div>
  );
}

/* ─────────────── How it works ─────────────── */
function HowItWorks() {
  const steps = [
    {
      n: "01",
      title: "Daftar & profil risiko",
      body: "Buat akun, isi kuesioner profil risiko 16 pertanyaan. Skor otomatis menentukan paket yang sesuai.",
    },
    {
      n: "02",
      title: "Aktivasi & KYC",
      body: "Verifikasi email, upload KTP + selfie. Admin Vistamaju review dalam 1×24 jam kerja.",
    },
    {
      n: "03",
      title: "Beli & tanda tangan",
      body: "Pilih paket advisory. Tanda tangan perjanjian elektronik dengan e-meterai sebelum membayar.",
    },
    {
      n: "04",
      title: "Akses signal & report",
      body: "Pembayaran terverifikasi (VA/QRIS atau manual transfer) — paket aktif & konten signal terbuka.",
    },
  ];
  return (
    <section id="cara-kerja" className="px-4 py-16 sm:px-6 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <Reveal inView className="max-w-2xl">
          <p className="eyebrow">Cara kerja</p>
          <h2 className="mt-3 text-display-lg text-navy-900">
            Dari daftar sampai akses signal — dalam 4 langkah.
          </h2>
        </Reveal>

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <Reveal key={i} index={i} inView>
              <div className="clay clay-press flex h-full flex-col p-6">
                <span className="clay-navy inline-flex h-11 w-11 items-center justify-center rounded-2xl font-mono text-sm font-bold">
                  {s.n}
                </span>
                <h3 className="mt-4 text-base font-semibold tracking-[-0.01em] text-navy-900">
                  {s.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─────────────── Audience ─────────────── */
function Audience({ viewer }: { viewer: Viewer }) {
  return (
    <section id="audience" className="px-4 py-16 sm:px-6 lg:py-24">
      <div className="mx-auto max-w-6xl">
        <Reveal inView className="max-w-2xl">
          <p className="eyebrow">Untuk siapa</p>
          <h2 className="mt-3 text-display-lg text-navy-900">
            Dirancang untuk yang serius di pasar finansial.
          </h2>
        </Reveal>

        <div className="mt-10 grid gap-5 lg:grid-cols-2">
          <Reveal index={0} inView>
            <AudienceCard
              label="Untuk Klien"
              title="Akses transparan ke advisory profesional."
              bullets={[
                "Profil risiko terukur — paket sesuai kemampuan",
                "Signal trading + analisa dari analis berpengalaman",
                "Performance fee dengan metode HWM (high-watermark)",
                "Notifikasi email + WhatsApp tiap transaksi",
              ]}
              cta={
                viewer
                  ? { label: "Menuju portal", href: viewer.portalUrl }
                  : { label: "Daftar sebagai klien", href: `${PORTAL_URL}/register` }
              }
            />
          </Reveal>
          <Reveal index={1} inView>
            <AudienceCard
              label="Untuk IB / Broker"
              title="Pipeline referral & manajemen klien yang rapi."
              bullets={[
                "Tracking komisi referral otomatis per transaksi",
                "Payout via Virtual Account semua bank Indonesia",
                "Dashboard portfolio klien dengan status & performance",
                "Integrasi langsung ke broker yang sudah terdaftar",
              ]}
              cta={
                viewer
                  ? { label: "Menuju portal", href: viewer.portalUrl }
                  : { label: "Hubungi tim", href: `${PORTAL_URL}/login` }
              }
              inverse
            />
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function AudienceCard({
  label,
  title,
  bullets,
  cta,
  inverse,
}: {
  label: string;
  title: string;
  bullets: string[];
  cta: { label: string; href: string };
  inverse?: boolean;
}) {
  return (
    <div className={(inverse ? "clay-navy" : "clay") + " clay-press relative h-full overflow-hidden p-8 sm:p-10"}>
      <p
        className={
          "text-xs font-medium uppercase tracking-[0.14em] " +
          (inverse ? "text-navy-300" : "text-accent2-700")
        }
      >
        {label}
      </p>
      <h3
        className={
          "mt-3 text-2xl font-semibold tracking-[-0.015em] " +
          (inverse ? "text-white" : "text-navy-900")
        }
      >
        {title}
      </h3>
      <ul className="mt-6 space-y-3">
        {bullets.map((b, i) => (
          <li
            key={i}
            className={
              "flex items-start gap-2.5 text-sm leading-relaxed " +
              (inverse ? "text-navy-100" : "text-slate-700")
            }
          >
            <CheckCircle2
              className={
                "mt-0.5 h-4 w-4 shrink-0 " + (inverse ? "text-accent2-300" : "text-emerald-600")
              }
            />
            <span>{b}</span>
          </li>
        ))}
      </ul>
      <div className="mt-8">
        <Button
          asChild
          size="lg"
          variant={inverse ? "secondary" : "clay"}
          className={inverse ? "rounded-2xl bg-white text-navy-900 hover:bg-zinc-100" : ""}
        >
          <Link href={cta.href}>
            {cta.label}
            <ArrowRight className="ml-1 h-4 w-4" />
          </Link>
        </Button>
      </div>
    </div>
  );
}

/* ─────────────── Final CTA ─────────────── */
function FinalCTA({ viewer }: { viewer: Viewer }) {
  return (
    <section className="px-4 py-16 sm:px-6 lg:py-24">
      <Reveal inView className="relative mx-auto max-w-4xl">
        <div className="clay relative overflow-hidden px-6 py-14 text-center sm:px-10">
          <MarketLine
            variant="navy"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full opacity-30"
          />
          <Constellation className="pointer-events-none absolute -right-4 -top-6 h-40 w-56 opacity-50" />
          <Monogram className="relative mx-auto mb-6 h-16 w-16 text-navy-900" />
          <h2 className="relative text-balance text-display-lg text-navy-900">
            {viewer
              ? "Anda sudah terdaftar — lanjutkan di portal."
              : "Mulai langkah pertama Anda di govista."}
          </h2>
          <p className="relative mx-auto mt-4 max-w-xl text-balance text-[15px] leading-relaxed text-slate-600 sm:text-base">
            {viewer
              ? "Akses langganan, signal trading, perjanjian, dan invoice — semua dalam satu portal."
              : "Pendaftaran gratis. Tidak ada biaya tersembunyi. Anda hanya membayar paket advisory yang Anda pilih."}
          </p>
          <div className="relative mt-8 flex flex-wrap items-center justify-center gap-3">
            {viewer ? (
              <Button asChild size="lg" variant="clay">
                <Link href={viewer.portalUrl}>
                  Menuju portal
                  <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild size="lg" variant="clay">
                  <Link href={`${PORTAL_URL}/register`}>
                    Buat akun sekarang
                    <ArrowRight className="ml-1 h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="rounded-2xl">
                  <Link href={`${PORTAL_URL}/login`}>Sudah punya akun</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </Reveal>
    </section>
  );
}

/* ─────────────── Footer ─────────────── */
function Footer() {
  return (
    <footer className="px-4 pb-10 sm:px-6">
      <div className="clay mx-auto max-w-6xl p-8 sm:p-10">
        <div className="grid gap-10 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <Logo size="md" />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-600">
              Portal layanan klien PT Vistamaju Penasihat Berjangka — perusahaan advisory CFD
              &amp; futures.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {[
                { icon: <Award className="h-4 w-4" />, t: "Advisory profesional" },
                { icon: <Lock className="h-4 w-4" />, t: "E-meterai" },
                { icon: <Users className="h-4 w-4" />, t: "Klien · IB · Broker" },
              ].map((b) => (
                <span
                  key={b.t}
                  className="clay-sm inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-navy-700"
                >
                  {b.icon}
                  {b.t}
                </span>
              ))}
            </div>
          </div>

          <FooterCol
            heading="Portal"
            links={[
              { label: "Masuk", href: `${PORTAL_URL}/login` },
              { label: "Daftar", href: `${PORTAL_URL}/register` },
              { label: "Lupa password", href: `${PORTAL_URL}/forgot-password` },
            ]}
          />
          <FooterCol
            heading="Perusahaan"
            links={[
              { label: "Layanan", href: "#layanan" },
              { label: "Cara kerja", href: "#cara-kerja" },
              { label: "Untuk siapa", href: "#audience" },
            ]}
          />
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-zinc-200/70 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} PT Vistamaju Penasihat Berjangka.</p>
          <p>Layanan ini hanya untuk klien terdaftar. Trading CFD/futures mengandung risiko tinggi.</p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({
  heading,
  links,
}: {
  heading: string;
  links: { label: string; href: string }[];
}) {
  return (
    <div>
      <h4 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
        {heading}
      </h4>
      <ul className="mt-4 space-y-2">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="text-sm text-slate-700 transition-colors hover:text-navy-900"
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
