import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

type Step = { key: string; label: string };

export function StepProgress({
  steps,
  currentIndex,
}: {
  steps: Step[];
  currentIndex: number;
}) {
  return (
    <ol className="flex w-full items-center justify-between gap-2">
      {steps.map((step, idx) => {
        const isDone = idx < currentIndex;
        const isActive = idx === currentIndex;
        return (
          <li key={step.key} className="flex flex-1 items-center">
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl font-mono text-sm font-semibold tabular-nums transition-all duration-300",
                  isDone && "clay-navy text-white",
                  isActive && "clay-accent text-white",
                  !isDone && !isActive && "clay-sm border border-navy-100 text-navy-400"
                )}
              >
                {isDone ? <Check className="h-4 w-4" /> : idx + 1}
              </span>
              <span
                className={cn(
                  "hidden text-sm font-medium transition-colors sm:inline",
                  isActive ? "text-navy-900" : isDone ? "text-navy-700" : "text-slate-400"
                )}
              >
                {step.label}
              </span>
            </div>
            {idx < steps.length - 1 && (
              <div
                className={cn(
                  "mx-2 h-0.5 flex-1 rounded-full transition-colors duration-300 sm:mx-4",
                  isDone ? "bg-accent2-600" : "bg-navy-100"
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
