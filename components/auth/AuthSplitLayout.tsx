import type { ReactNode } from "react";
import Head from "next/head";
import { Logo } from "@/components/brand/Logo";
import { MarketLine } from "@/components/brand/MarketLine";

type Props = {
  children: ReactNode;
  title?: string;
};

/**
 * Refined split layout for auth flows. Left panel: navy-900 architectural
 * surface with brand wordmark, headline, and compliance line. Right panel:
 * clean white form area, generous padding.
 */
export function AuthSplitLayout({ children, title }: Props) {
  return (
    <>
      <Head>
        <title>{title ? `${title} — govista` : "govista"}</title>
      </Head>
      <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
        {/* Left — navy architectural panel */}
        <aside className="relative hidden overflow-hidden bg-navy-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
          {/* Soft radial highlights — ambient lighting */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.25]"
            style={{
              backgroundImage:
                "radial-gradient(circle at 18% 12%, rgb(96 165 250 / 0.75), transparent 45%), radial-gradient(circle at 82% 88%, rgb(37 99 235 / 0.55), transparent 50%)",
            }}
          />
          {/* Chart-paper signature grid */}
          <div
            aria-hidden
            className="market-grid pointer-events-none absolute inset-0 opacity-40"
          />
          {/* Floating clay plate top-right — adds depth */}
          <div
            aria-hidden
            className="clay-navy pointer-events-none absolute -right-12 top-20 h-44 w-52 rotate-[7deg] motion-safe:animate-float"
          />
          {/* Floating clay plate mid-left */}
          <div
            aria-hidden
            className="clay-navy pointer-events-none absolute -left-10 bottom-40 h-32 w-64 -rotate-[5deg]"
          />
          {/* Market-line signature sweeping the lower edge */}
          <MarketLine
            variant="light"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full opacity-70"
          />
          {/* Fine grid line at bottom for editorial feel */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent"
          />

          <div className="relative">
            <Logo size="lg" inverse />
          </div>

          <div className="relative max-w-md">
            <p className="text-xs uppercase tracking-[0.18em] text-navy-300">
              Portal layanan klien
            </p>
            <h1 className="mt-3 text-balance text-4xl font-semibold leading-[1.1] tracking-[-0.02em]">
              Akses paket advisory CFD &amp; futures dari Vistamaju.
            </h1>
            <p className="mt-5 text-balance text-[15px] leading-relaxed text-navy-200">
              Profil risiko terukur, KYC terverifikasi, perjanjian e-meterai, dan akses
              langsung ke signal &amp; advisory.
            </p>
          </div>

          <div className="relative flex items-center gap-3 text-xs text-navy-300">
            <span className="inline-block h-px w-8 bg-navy-300/60" />
            <span>PT Vistamaju Penasihat Berjangka</span>
          </div>
        </aside>

        {/* Right — form area */}
        <section className="flex items-center justify-center bg-white p-6 sm:p-10">
          <div className="w-full max-w-md">
            <div className="mb-6 flex items-center justify-between lg:mb-4">
              <div className="lg:hidden">
                <Logo size="lg" />
              </div>
            </div>
            {children}
          </div>
        </section>
      </div>
    </>
  );
}
