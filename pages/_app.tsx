import "@/styles/globals.css";
import type { AppProps } from "next/app";
import type { ReactElement, ReactNode } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { SessionProvider } from "next-auth/react";
import type { Session } from "next-auth";
import { Inter, JetBrains_Mono } from "next/font/google";
import { Toaster } from "react-hot-toast";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ConfirmProvider } from "@/components/ui/confirm-dialog";

type ComponentWithLayout = AppProps["Component"] & {
  getLayout?: (page: ReactElement) => ReactNode;
};

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

// JetBrains Mono used as Geist-alternative for tabular numerics in
// financial contexts (purchase amounts, signal entry/SL/TP, etc.).
const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export default function App({
  Component,
  pageProps: { session, ...pageProps },
}: AppProps<{ session: Session | null }>) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();

  // Premium page transition: subtle fade + slight Y + tiny scale.
  // Easing [0.22, 1, 0.36, 1] = ease-out-quint (fast in, slow settle).
  // Key on router.route (not asPath) so same-route param/query changes
  // don't trigger a full transition — only true page changes do.
  const easeOut: [number, number, number, number] = [0.22, 1, 0.36, 1];
  const easeIn: [number, number, number, number] = [0.4, 0, 1, 1];
  const variants = reduceMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1, transition: { duration: 0.15 } },
        exit: { opacity: 0, transition: { duration: 0.1 } },
      }
    : {
        initial: { opacity: 0, y: 12, scale: 0.99 },
        animate: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.4, ease: easeOut },
        },
        exit: {
          opacity: 0,
          y: -6,
          scale: 0.995,
          transition: { duration: 0.22, ease: easeIn },
        },
      };

  // Pages that provide getLayout (dashboard/admin) own a persistent shell and
  // run a content-only transition inside it — so the Sidebar + Header never get
  // caught in the page-transition animation. Everything else (auth, landing,
  // sim) animates as a whole page here.
  const getLayout = (Component as ComponentWithLayout).getLayout;
  const page = <Component {...pageProps} />;

  return (
    <SessionProvider session={session}>
      <Head>
        {/* Default title — pages override via their own <Head> or layout. */}
        <title>govista</title>
      </Head>
      {/* Root-level font vars so body-portaled Radix content inherits Inter. */}
      <style jsx global>{`
        :root {
          --font-sans: ${inter.style.fontFamily};
          --font-mono: ${mono.style.fontFamily};
        }
      `}</style>
      <ConfirmProvider>
        <main className={`${inter.variable} ${mono.variable} font-sans`}>
          {getLayout ? (
            getLayout(page)
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={router.route}
                variants={variants}
                initial="initial"
                animate="animate"
                exit="exit"
                style={{ willChange: "opacity, transform" }}
              >
                {page}
              </motion.div>
            </AnimatePresence>
          )}
        </main>
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 4000,
            style: {
              borderRadius: "8px",
              border: "1px solid #e2e8f0",
              padding: "10px 14px",
              fontSize: "14px",
            },
            success: {
              iconTheme: { primary: "#059669", secondary: "white" },
            },
            error: {
              iconTheme: { primary: "#dc2626", secondary: "white" },
            },
          }}
        />
      </ConfirmProvider>
    </SessionProvider>
  );
}
