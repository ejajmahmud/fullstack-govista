import Link from "next/link";
import { useRouter } from "next/router";
import { useSession } from "next-auth/react";
import { motion } from "framer-motion";
import {
  Home,
  Package,
  Receipt,
  ScrollText,
  UserCircle,
  Users,
  ShieldCheck,
  Boxes,
  ListChecks,
  FileText,
  Settings,
  BarChart3,
  Beaker,
  Building2,
  FileSpreadsheet,
  Bell,
  IdCard,
  Ticket,
  FileSignature,
  MessageCircle,
  CandlestickChart,
  HandCoins,
  UserCog,
  LifeBuoy,
  Headset,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { useUiStore } from "@/stores/useUiStore";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/lib/db/types";

type NavGroup = { label?: string; items: NavItem[] };
type NavItem = { label: string; href: string; icon: LucideIcon };

const ROLE_LABEL: Record<UserRole, string> = {
  user: "Klien Vistamaju",
  super_admin: "Admin console",
  customer_service: "Customer Service",
  head_coordinator: "Koordinator Sales",
  agent: "Agent",
};

const USER_GROUPS: NavGroup[] = [
  {
    items: [
      { label: "Beranda", href: "/dashboard", icon: Home },
      { label: "Market", href: "/dashboard/market", icon: CandlestickChart },
    ],
  },
  {
    label: "Layanan",
    items: [
      { label: "Produk", href: "/dashboard/products", icon: Package },
      { label: "Langganan", href: "/dashboard/subscriptions", icon: ScrollText },
      { label: "Pembelian", href: "/dashboard/purchases", icon: Receipt },
      { label: "Invoice", href: "/dashboard/invoices", icon: FileText },
    ],
  },
  {
    label: "Lainnya",
    items: [
      { label: "Pialang", href: "/dashboard/brokers", icon: Building2 },
      { label: "Bantuan", href: "/dashboard/support", icon: LifeBuoy },
      { label: "Profil", href: "/dashboard/profile", icon: UserCircle },
    ],
  },
];

const SUPER_ADMIN_GROUPS: NavGroup[] = [
  {
    items: [{ label: "Overview", href: "/admin", icon: Home }],
  },
  {
    label: "Operasional",
    items: [
      { label: "Support", href: "/admin/support", icon: Headset },
      { label: "Review KYC", href: "/admin/kyc", icon: ShieldCheck },
      { label: "Pembelian", href: "/admin/purchases", icon: Receipt },
      { label: "Pengguna", href: "/admin/users", icon: Users },
      { label: "User WPA", href: "/admin/user-wpa", icon: IdCard },
      { label: "Voucher", href: "/admin/vouchers", icon: Ticket },
    ],
  },
  {
    label: "Katalog",
    items: [
      { label: "Produk", href: "/admin/products", icon: Boxes },
      { label: "Kuesioner", href: "/admin/questionnaire", icon: ListChecks },
      { label: "Perjanjian Registrasi", href: "/admin/agreements", icon: FileText },
      { label: "Perjanjian User", href: "/admin/perjanjian-template", icon: FileSignature },
    ],
  },
  {
    label: "Komisi & IB",
    items: [
      { label: "Komisi", href: "/admin/commissions", icon: HandCoins },
      { label: "Pialang", href: "/admin/brokers", icon: Building2 },
      { label: "Laporan trading", href: "/admin/trading-reports", icon: FileSpreadsheet },
      { label: "Invoice", href: "/admin/invoices", icon: FileText },
    ],
  },
  {
    label: "Insight",
    items: [
      { label: "Laporan", href: "/admin/reports", icon: BarChart3 },
      { label: "Kinerja CS", href: "/admin/support/reports", icon: Headset },
    ],
  },
  {
    label: "Sistem",
    items: [
      { label: "Role & Staf", href: "/admin/roles", icon: UserCog },
      { label: "Log notifikasi", href: "/admin/notifications", icon: Bell },
      { label: "Test WhatsApp", href: "/admin/whatsapp-test", icon: MessageCircle },
      { label: "Simulator", href: "/admin/simulators", icon: Beaker },
      { label: "Konfigurasi", href: "/admin/config", icon: Settings },
    ],
  },
];

const CS_GROUPS: NavGroup[] = [
  {
    label: "Operasional",
    items: [
      { label: "Support", href: "/admin/support", icon: Headset },
      { label: "Review KYC", href: "/admin/kyc", icon: ShieldCheck },
      { label: "Pembelian", href: "/admin/purchases", icon: Receipt },
      { label: "Pengguna", href: "/admin/users", icon: Users },
    ],
  },
  { label: "Akun", items: [{ label: "Profil", href: "/dashboard/profile", icon: UserCircle }] },
];

const COORDINATOR_GROUPS: NavGroup[] = [
  {
    label: "Tim",
    items: [
      { label: "Ringkasan", href: "/team", icon: Home },
      { label: "Manajemen User", href: "/team/users", icon: Users },
      { label: "Penjualan", href: "/team/sales", icon: BarChart3 },
      { label: "Komisi Saya", href: "/team/commissions", icon: HandCoins },
      { label: "Laporan Keuangan", href: "/team/finance", icon: Receipt },
    ],
  },
  { label: "Akun", items: [{ label: "Profil", href: "/dashboard/profile", icon: UserCircle }] },
];

const AGENT_GROUPS: NavGroup[] = [
  {
    label: "Sales",
    items: [
      { label: "Ringkasan", href: "/sales", icon: Home },
      { label: "Klien Saya", href: "/sales/clients", icon: Users },
      { label: "Ringkasan Penjualan", href: "/sales/earnings", icon: BarChart3 },
      { label: "Laporan Keuangan", href: "/sales/finance", icon: Receipt },
    ],
  },
  { label: "Akun", items: [{ label: "Profil", href: "/dashboard/profile", icon: UserCircle }] },
];

const ROLE_GROUPS: Record<UserRole, NavGroup[]> = {
  user: USER_GROUPS,
  super_admin: SUPER_ADMIN_GROUPS,
  customer_service: CS_GROUPS,
  head_coordinator: COORDINATOR_GROUPS,
  agent: AGENT_GROUPS,
};

type Props = { name?: string; email?: string };

function initials(name?: string, email?: string) {
  const base = (name || "").trim() || (email || "");
  const parts = base.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Sidebar({ name, email }: Props) {
  const router = useRouter();
  const { data: session } = useSession();
  const role = ((session?.user?.role as UserRole | undefined) ?? "user") as UserRole;
  const open = useUiStore((s) => s.sidebarOpen);
  const setSidebar = useUiStore((s) => s.setSidebar);
  const groups = ROLE_GROUPS[role] ?? USER_GROUPS;
  const homeHref = groups[0]?.items[0]?.href ?? "/dashboard";

  const isActive = (href: string) => {
    if (["/dashboard", "/admin", "/team", "/sales"].includes(href)) return router.pathname === href;
    return router.pathname.startsWith(href);
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-navy-950/50 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebar(false)}
          aria-hidden
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 transform flex-col border-r border-white/60 bg-white/70 backdrop-blur-2xl backdrop-saturate-150 transition-transform duration-300 lg:static lg:h-screen lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-16 items-center px-5">
          <Link href={homeHref} className="transition-opacity hover:opacity-80">
            <Logo size="md" />
          </Link>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-2">
          {groups.map((group, gi) => (
            <div key={gi}>
              {group.label && (
                <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  {group.label}
                </p>
              )}
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const active = isActive(item.href);
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setSidebar(false)}
                        className={cn(
                          "group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors duration-200",
                          active ? "text-white" : "text-slate-600 hover:text-navy-900"
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId="nav-active"
                            aria-hidden
                            className="clay-navy absolute inset-0 -z-10 rounded-xl"
                            transition={{ type: "spring", stiffness: 420, damping: 36 }}
                          />
                        )}
                        <span
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors",
                            active
                              ? "bg-white/15 text-white"
                              : "bg-white/70 text-slate-500 shadow-glass-sm group-hover:text-navy-900"
                          )}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="truncate">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="p-3">
          <div className="clay-sm flex items-center gap-3 rounded-2xl p-2.5">
            <span className="clay-accent flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold">
              {initials(name, email)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-navy-900">{name || "Pengguna"}</p>
              <p className="truncate text-[11px] text-slate-500">{ROLE_LABEL[role] ?? "Pengguna"}</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
