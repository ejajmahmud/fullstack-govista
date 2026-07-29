import { cn } from "@/lib/utils";

type MarketLineProps = {
  className?: string;
  variant?: "navy" | "light";
  area?: boolean;
  animated?: boolean;
};

const PATH =
  "M0 78 L40 70 L72 84 L108 56 L142 64 L178 40 L214 52 L250 30 L288 44 L320 22 L360 34 L400 12";

export function MarketLine({
  className,
  variant = "navy",
  area = true,
  animated = true,
}: MarketLineProps) {
  const stroke = variant === "light" ? "#bfdbfe" : "#2563eb";
  const gid = `ml-${variant}`;
  return (
    <svg
      viewBox="0 0 400 100"
      fill="none"
      preserveAspectRatio="none"
      aria-hidden
      className={cn("block", className)}
    >
      <defs>
        <linearGradient id={`${gid}-fill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity={variant === "light" ? 0.28 : 0.16} />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${gid}-stroke`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.35" />
          <stop offset="55%" stopColor={stroke} stopOpacity="1" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.9" />
        </linearGradient>
      </defs>
      {area && (
        <path d={`${PATH} L400 100 L0 100 Z`} fill={`url(#${gid}-fill)`} />
      )}
      <path
        d={PATH}
        stroke={`url(#${gid}-stroke)`}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        strokeDasharray={1}
        className={animated ? "animate-draw-line" : undefined}
      />
    </svg>
  );
}
