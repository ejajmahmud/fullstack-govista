import { Check, Clock, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";

type StepState = "done" | "current" | "upcoming" | "error";

export type TimelineStep = {
  key: string;
  title: string;
  description?: string;
  timestamp?: string | null;
  state: StepState;
};

export function StatusTimeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <ol className="relative">
      {steps.map((step, idx) => {
        const isLast = idx === steps.length - 1;
        return (
          <li key={step.key} className="relative flex gap-4 pb-8 last:pb-0">
            {!isLast && (
              <span
                className={cn(
                  "absolute left-[1.125rem] top-10 -ml-px h-full w-0.5 rounded-full",
                  step.state === "done" ? "bg-accent2-500" : "bg-navy-100"
                )}
              />
            )}
            <span
              className={cn(
                "relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl transition-shadow",
                step.state === "done" && "clay-navy text-white",
                step.state === "current" && "clay-accent text-white",
                step.state === "error" && "rounded-2xl border-2 border-red-500 bg-red-500 text-white shadow-e1",
                step.state === "upcoming" && "clay-sm border border-navy-100 text-navy-400"
              )}
            >
              {step.state === "done" ? (
                <Check className="h-4 w-4" />
              ) : step.state === "current" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : step.state === "error" ? (
                <X className="h-4 w-4" />
              ) : (
                <Clock className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0 flex-1 pt-1">
              <p
                className={cn(
                  "text-sm font-semibold",
                  step.state === "upcoming" ? "text-slate-400" : "text-navy-900",
                  step.state === "error" && "text-red-700"
                )}
              >
                {step.title}
              </p>
              {step.description && (
                <p className="mt-0.5 text-sm text-slate-500">{step.description}</p>
              )}
              {step.timestamp && (
                <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-400">{step.timestamp}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
