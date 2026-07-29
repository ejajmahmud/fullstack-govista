import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Refined Card primitives — hairline-bordered, no heavy shadow.
 * Compose: <Card><CardHeader><CardTitle>…</CardTitle></CardHeader><CardContent>…</CardContent></Card>
 */
type CardProps = React.HTMLAttributes<HTMLDivElement> & {
  /** Variant — "solid" (default), "glass" (frosted), "muted", or "clay". */
  variant?: "solid" | "glass" | "muted" | "clay";
  /** Interactive — adds cursor-follow spotlight + hover lift (for clickable cards). */
  interactive?: boolean;
};

const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, variant = "solid", interactive = false, onMouseMove, ...props }, ref) => {
    // "glass" now renders as soft clay (clay-sm) so the whole app inherits the
    // claymorphism look without per-page edits. "clay" = full rounded clay.
    const isClay = variant === "clay" || variant === "glass";
    const base =
      variant === "clay"
        ? "clay"
        : variant === "glass"
        ? "clay-sm"
        : variant === "muted"
        ? "rounded-2xl border border-zinc-200/70 bg-zinc-50/60 backdrop-blur-md"
        : "rounded-lg border border-zinc-200 bg-white shadow-e1";

    const interactiveClass = interactive
      ? isClay
        ? "clay-press cursor-pointer"
        : "hover-lift spotlight"
      : "";

    const handleMove =
      interactive && !isClay
        ? (e: React.MouseEvent<HTMLDivElement>) => {
            const el = e.currentTarget;
            const r = el.getBoundingClientRect();
            el.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
            el.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
            onMouseMove?.(e);
          }
        : onMouseMove;

    return (
      <div
        ref={ref}
        onMouseMove={handleMove}
        className={cn(base, interactiveClass, className)}
        {...props}
      />
    );
  }
);
Card.displayName = "Card";

const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("flex flex-col space-y-1 px-5 py-4 sm:px-6", className)}
      {...props}
    />
  )
);
CardHeader.displayName = "CardHeader";

const CardTitle = React.forwardRef<
  HTMLHeadingElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h3
    ref={ref}
    className={cn(
      "text-base font-semibold leading-snug tracking-[-0.01em] text-navy-900",
      className
    )}
    {...props}
  />
));
CardTitle.displayName = "CardTitle";

const CardDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn("text-sm text-slate-500", className)}
    {...props}
  />
));
CardDescription.displayName = "CardDescription";

const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("px-5 pb-5 sm:px-6 sm:pb-6", className)}
      {...props}
    />
  )
);
CardContent.displayName = "CardContent";

const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "flex items-center gap-2 border-t border-zinc-100 bg-zinc-50/50 px-5 py-3 sm:px-6",
        className
      )}
      {...props}
    />
  )
);
CardFooter.displayName = "CardFooter";

export { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter };
