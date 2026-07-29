import type { ReactNode } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { motion, useReducedMotion } from "framer-motion";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { SupportBubble } from "./SupportBubble";

type Props = {
  title: string;
  email: string;
  name: string;
  children: ReactNode;
};

export function DashboardLayout({ title, email, name, children }: Props) {
  const router = useRouter();
  const reduce = useReducedMotion();
  return (
    <>
      <Head>
        <title>{`${title} — govista`}</title>
      </Head>
      <div className="relative min-h-screen bg-[#f3f6fc] lg:flex lg:h-screen lg:overflow-hidden">
        {/* Ambient lighting layer — far behind everything */}
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-0"
          style={{
            background:
              "radial-gradient(50rem 50rem at 5% -4%, rgb(37 99 235 / 0.06), transparent 60%), radial-gradient(45rem 45rem at 100% 8%, rgb(15 23 42 / 0.04), transparent 55%), radial-gradient(40rem 40rem at 50% 110%, rgb(96 165 250 / 0.05), transparent 60%)",
          }}
        />
        <Sidebar name={name} email={email} />
        <div className="relative z-10 flex min-h-screen flex-1 flex-col lg:h-screen lg:min-h-0">
          <Header title={title} email={email} name={name} />
          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 lg:min-h-0 lg:overflow-y-auto">
            {/* Content-only transition — Sidebar + Header above stay static. */}
            <motion.div
              key={router.asPath}
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              style={{ willChange: "opacity, transform" }}
            >
              {children}
            </motion.div>
          </main>
        </div>
        <SupportBubble />
      </div>
    </>
  );
}
