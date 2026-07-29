import * as React from "react";
import { CheckCircle2, Info, AlertTriangle, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = "info" | "success" | "warning" | "danger";

const STYLES: Record<Tone, { wrap: string; icon: React.ReactNode }> = {
  info: {
    wrap: "border-accent2-200 bg-accent2-50 text-accent2-900",
    icon: <Info className="h-4 w-4 text-accent2-600" />,
  },
  success: {
    wrap: "border-emerald-200 bg-emerald-50 text-emerald-900",
    icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" />,
  },
  warning: {
    wrap: "border-amber-200 bg-amber-50 text-amber-900",
    icon: <AlertTriangle className="h-4 w-4 text-amber-600" />,
  },
  danger: {
    wrap: "border-rose-200 bg-rose-50 text-rose-900",
    icon: <AlertCircle className="h-4 w-4 text-rose-600" />,
  },
};

/**
 * Inline status banner for form-area / page-top notices. Hairline-style.
 */
export function Banner({
  tone = "info",
  children,
  className,
}: {
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
}) {
  const s = STYLES[tone];
  return (
    <div
      className={cn(
        "mt-6 flex items-start gap-2 rounded-md border px-3 py-2.5 text-sm",
        s.wrap,
        className
      )}
    >
      <span className="mt-0.5">{s.icon}</span>
      <div className="flex-1">{children}</div>
    </div>
  );
}
