import type { ReactElement } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";

type LayoutProps = { email?: string; name?: string };

/**
 * Per-page layout factory (Next.js Pages Router persistent layout). Wrapping a
 * page with this keeps the Sidebar + Header mounted across navigations — only
 * the page content swaps. The active role is read from the session inside the
 * Sidebar, so pages only need to pass a title.
 */
export function withDashboardLayout(title: string) {
  return function getLayout(page: ReactElement<LayoutProps>) {
    const { email, name } = page.props;
    return (
      <DashboardLayout title={title} email={email ?? ""} name={name ?? ""}>
        {page}
      </DashboardLayout>
    );
  };
}
