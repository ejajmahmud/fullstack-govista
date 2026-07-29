import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Refined button — confident weight, hairline ring on outline variant,
 * crisp navy primary + blue accent CTA. Subtle hover state shifts.
 */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 active:scale-[0.98]",
  {
    variants: {
      variant: {
        // Primary CTA — navy
        default:
          "bg-navy-900 text-white shadow-xs hover:bg-navy-800 active:bg-navy-950",
        // Accent CTA — vivid blue (for sign / pay / approve)
        accent:
          "bg-accent2-600 text-white shadow-xs hover:bg-accent2-700 active:bg-accent2-800",
        // Clay CTA — soft inflated blue (claymorphism)
        clay:
          "clay-accent !rounded-2xl font-semibold transition-transform hover:brightness-[1.06] active:scale-[0.97]",
        // Destructive — used for archive/reject/cancel
        destructive:
          "bg-rose-600 text-white shadow-xs hover:bg-rose-700 active:bg-rose-800",
        // Outline — neutral secondary action
        outline:
          "border border-zinc-200 bg-white text-navy-900 hover:bg-zinc-50 hover:border-zinc-300",
        // Secondary — soft fill for tertiary actions
        secondary:
          "bg-zinc-100 text-navy-900 hover:bg-zinc-200",
        // Ghost — minimal, for compact toolbars
        ghost:
          "text-navy-900 hover:bg-zinc-100",
        // Link — inline text-like button
        link: "text-accent2-700 underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-11 rounded-md px-6 text-[15px]",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
