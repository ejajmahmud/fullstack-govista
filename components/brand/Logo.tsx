import { cn } from "@/lib/utils";

type LogoProps = {
  className?: string;
  size?: "sm" | "md" | "lg" | "xl";
  /** Render in white/inverted color (e.g. on navy panel). */
  inverse?: boolean;
};

const sizeClass: Record<NonNullable<LogoProps["size"]>, string> = {
  sm: "text-base",
  md: "text-lg",
  lg: "text-2xl",
  xl: "text-3xl md:text-4xl",
};

/**
 * Refined govista wordmark — lowercase, Inter Display-tight tracking,
 * with a subtle bullet mark separating brand from tagline-ready context.
 */
export function Logo({ className, size = "md", inverse }: LogoProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-semibold tracking-[-0.025em] lowercase",
        sizeClass[size],
        inverse ? "text-white" : "text-navy-900",
        className
      )}
    >
      <span aria-hidden className="relative inline-flex h-1.5 w-1.5">
        <span
          className={cn(
            "absolute inset-0 rounded-full motion-safe:animate-pulse-ring",
            inverse ? "bg-white" : "bg-accent2-500"
          )}
        />
        <span
          className={cn(
            "relative inline-block h-1.5 w-1.5 rounded-full",
            inverse ? "bg-white" : "bg-accent2-600"
          )}
        />
      </span>
      govista
    </span>
  );
}
