import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  ShoppingBag,
  ScrollText,
  Bell,
  Users,
  Landmark,
  PartyPopper,
  ArrowRight,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Step = {
  icon: React.ReactNode;
  title: string;
  body: string;
};

const STEPS: Step[] = [
  {
    icon: <PartyPopper className="h-6 w-6 text-emerald-600" />,
    title: "Selamat datang di Vistamaju",
    body: "Akun Anda sudah aktif. Mari kami tunjukkan beberapa fitur yang bisa langsung Anda pakai.",
  },
  {
    icon: <ShoppingBag className="h-6 w-6 text-emerald-600" />,
    title: "Katalog produk",
    body: "Pilih paket Education, Signal, EA, atau Combo. Setiap pembelian melalui tanda tangan e-meterai sebelum pembayaran.",
  },
  {
    icon: <ScrollText className="h-6 w-6 text-emerald-600" />,
    title: "Langganan & riwayat",
    body: "Pantau langganan aktif, sisa hari, dan riwayat pembelian dari menu samping.",
  },
  {
    icon: <Landmark className="h-6 w-6 text-emerald-600" />,
    title: "Pialang rekomendasi",
    body: "Lihat daftar pialang yang bekerja sama dengan kami. Setiap pendaftaran melalui link kami menggunakan IB code yang sah.",
  },
  {
    icon: <Users className="h-6 w-6 text-emerald-600" />,
    title: "Program afiliasi",
    body: "Ajak teman, dapatkan komisi otomatis untuk setiap pembelian yang berhasil mereka selesaikan.",
  },
  {
    icon: <Bell className="h-6 w-6 text-emerald-600" />,
    title: "Notifikasi",
    body: "Email, WhatsApp, dan dashboard akan update otomatis untuk setiap kejadian penting di akun Anda.",
  },
];

/**
 * One-shot welcome tour that fires the first time a user lands on the dashboard
 * with `status === "active"` and no `tourCompletedAt` flag in the DB.
 *
 * On dismiss (Selesai or skip), POSTs to /api/profile/complete-tour. If the
 * user closes the tab mid-tour, no flag is set and the tour will run again
 * next visit — that's intentional. The flag is set only when the user
 * actively dismisses, signalling they've seen the content.
 */
export function WelcomeTour({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [closing, setClosing] = useState(false);

  const isLast = step === STEPS.length - 1;
  const current = STEPS[step];

  const finish = async () => {
    setClosing(true);
    try {
      await fetch("/api/profile/complete-tour", { method: "POST" });
    } catch {
      // best-effort; failures don't block dismissal
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="clay w-full max-w-lg overflow-hidden rounded-3xl bg-white">
        <div className="relative bg-gradient-to-br from-emerald-50 to-emerald-100 px-8 pb-6 pt-10">
          <button
            type="button"
            onClick={finish}
            disabled={closing}
            className="absolute right-4 top-4 text-xs font-medium text-slate-500 hover:text-slate-700"
          >
            Lewati
          </button>
          <div className="clay-sm flex h-14 w-14 items-center justify-center rounded-2xl bg-white">
            {current.icon}
          </div>
          <h3 className="mt-5 text-xl font-bold text-slate-900">{current.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">{current.body}</p>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-slate-100 px-8 py-4">
          <div className="flex gap-1.5">
            {STEPS.map((_, i) => (
              <span
                key={i}
                className={cn(
                  "h-1.5 w-6 rounded-full transition-colors",
                  i === step
                    ? "bg-emerald-500"
                    : i < step
                      ? "bg-emerald-300"
                      : "bg-slate-200"
                )}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {step > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setStep((s) => s - 1)}
                disabled={closing}
              >
                Kembali
              </Button>
            )}
            {isLast ? (
              <Button
                type="button"
                variant="clay"
                size="sm"
                onClick={finish}
                disabled={closing}
              >
                Selesai
              </Button>
            ) : (
              <Button
                type="button"
                variant="clay"
                size="sm"
                onClick={() => setStep((s) => s + 1)}
                disabled={closing}
              >
                Berikutnya <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
