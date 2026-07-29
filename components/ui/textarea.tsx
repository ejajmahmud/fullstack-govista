import * as React from "react";
import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => {
  return (
    <textarea
      className={cn(
        "flex min-h-[80px] w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-navy-900 transition-colors",
        "placeholder:text-slate-400",
        "focus-visible:outline-none focus-visible:border-accent2-400 focus-visible:ring-2 focus-visible:ring-accent2-200",
        "disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-zinc-50",
        className
      )}
      ref={ref}
      {...props}
    />
  );
});
Textarea.displayName = "Textarea";

export { Textarea };
