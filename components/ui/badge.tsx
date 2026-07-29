import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Status pill — subdued backgrounds + hairline ring, optional leading dot.
 * Used for purchase / subscription / KYC status indicators.
 */
const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap",
  {
    variants: {
      variant: {
        neutral: "bg-zinc-50 text-zinc-700 ring-zinc-200",
        info: "bg-accent2-50 text-accent2-700 ring-accent2-200",
        success: "bg-emerald-50 text-emerald-700 ring-emerald-200",
        warning: "bg-amber-50 text-amber-700 ring-amber-200",
        danger: "bg-rose-50 text-rose-700 ring-rose-200",
        violet: "bg-violet-50 text-violet-700 ring-violet-200",
        navy: "bg-navy-900 text-white ring-navy-900",
      },
      size: {
        sm: "px-1.5 py-0 text-[10px]",
        md: "px-2 py-0.5 text-xs",
        lg: "px-2.5 py-1 text-xs",
      },
    },
    defaultVariants: { variant: "neutral", size: "md" },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

const DOT_TONE: Record<NonNullable<BadgeProps["variant"]>, string> = {
  neutral: "bg-zinc-400",
  info: "bg-accent2-500",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
  violet: "bg-violet-500",
  navy: "bg-white",
};

export function Badge({ className, variant, size, dot, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant, size }), className)} {...props}>
      {dot && (
        <span
          aria-hidden
          className={cn("inline-block h-1.5 w-1.5 rounded-full", DOT_TONE[variant ?? "neutral"])}
        />
      )}
      {children}
    </span>
  );
}
