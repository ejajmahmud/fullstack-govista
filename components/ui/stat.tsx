import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * StatBlock — large numeric KPI, tabular numerics by default.
 * Use in admin overviews and product detail subscription stats.
 */
type StatTone = "default" | "info" | "success" | "warning" | "danger";

const TONE: Record<StatTone, { label: string; value: string; bg: string }> = {
  default: { label: "text-slate-500", value: "text-navy-900", bg: "" },
  info: { label: "text-accent2-700", value: "text-navy-900", bg: "" },
  success: { label: "text-emerald-700", value: "text-navy-900", bg: "" },
  warning: { label: "text-amber-700", value: "text-navy-900", bg: "" },
  danger: { label: "text-rose-700", value: "text-navy-900", bg: "" },
};

export function StatBlock({
  label,
  value,
  hint,
  icon,
  tone = "default",
  highlight,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: StatTone;
  highlight?: boolean;
  className?: string;
}) {
  const t = TONE[tone];
  return (
    <div
      className={cn(
        "clay-sm p-5",
        highlight && "ring-2 ring-accent2-200",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className={cn("text-xs font-medium uppercase tracking-wide", t.label)}>{label}</p>
        {icon && <span className={cn("h-4 w-4 shrink-0", t.label)}>{icon}</span>}
      </div>
      <p className={cn("mt-2 font-mono text-3xl font-semibold tabular-nums tracking-tight", t.value)}>
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
