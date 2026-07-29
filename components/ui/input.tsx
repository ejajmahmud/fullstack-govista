import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-10 w-full rounded-xl border border-white/70 bg-white/55 px-3.5 py-2 text-sm text-navy-900 shadow-glass-sm backdrop-blur-md transition-all",
          "placeholder:text-slate-400",
          "file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-navy-900",
          "focus-visible:bg-white/90 focus-visible:outline-none focus-visible:border-accent2-400 focus-visible:ring-2 focus-visible:ring-accent2-200",
          "disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-zinc-100/70",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
