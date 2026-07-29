import { useState } from "react";
import { signOut } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import { LogOut, Menu, User, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUiStore } from "@/stores/useUiStore";
import { NotificationBell } from "./NotificationBell";

type Props = {
  title: string;
  email: string;
  name: string;
};

function getInitials(name: string, email: string) {
  const base = name.trim() || email;
  const parts = base.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Header({ title, email, name }: Props) {
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const [menuOpen, setMenuOpen] = useState(false);
  const initials = getInitials(name, email);

  return (
    <header className="sticky top-0 z-20 border-b border-white/60 bg-white/60 backdrop-blur-2xl backdrop-saturate-150">
      <div className="flex h-16 items-center justify-between px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="rounded-xl lg:hidden"
            onClick={toggleSidebar}
            aria-label="Toggle sidebar"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-accent2-600">
              Portal
            </p>
            <h1 className="truncate text-[17px] font-semibold leading-tight tracking-[-0.01em] text-navy-900">
              {title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <NotificationBell />

          <div className="relative">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setMenuOpen((s) => !s)}
              className="clay-sm flex items-center gap-2 rounded-2xl py-1 pl-1 pr-2.5 transition-colors hover:bg-white/80"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
            >
              <span className="clay-accent flex h-8 w-8 items-center justify-center rounded-xl text-[11px] font-bold">
                {initials}
              </span>
              <span className="hidden max-w-[8rem] truncate text-sm font-medium text-navy-900 md:inline">
                {name || email}
              </span>
              <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 md:inline" />
            </motion.button>

            <AnimatePresence>
              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setMenuOpen(false)}
                    aria-hidden
                  />
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, scale: 0.95, y: -6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: -6 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="clay absolute right-0 z-20 mt-2 w-60 origin-top-right overflow-hidden rounded-2xl p-1.5"
                  >
                    <div className="px-3 py-2">
                      <p className="truncate text-sm font-semibold text-navy-900">{name || "—"}</p>
                      <p className="truncate text-xs text-slate-500">{email}</p>
                    </div>
                    <div className="my-1 border-t border-white/60" />
                    <button
                      type="button"
                      role="menuitem"
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-navy-900 transition-colors hover:bg-white/70"
                      onClick={() => (window.location.href = "/dashboard/profile")}
                    >
                      <User className="h-4 w-4 text-slate-400" /> Profil
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-rose-600 transition-colors hover:bg-rose-50"
                      onClick={() => signOut({ callbackUrl: "/login" })}
                    >
                      <LogOut className="h-4 w-4" /> Keluar
                    </button>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
}
