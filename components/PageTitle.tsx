import Head from "next/head";

/**
 * Lightweight helper to set the document <title> per page.
 * Output format: "<title> — govista". Use only on pages that don't already
 * render through DashboardLayout / AuthSplitLayout (those layouts handle it).
 */
export function PageTitle({ title }: { title: string }) {
  return (
    <Head>
      <title>{`${title} — govista`}</title>
    </Head>
  );
}
