import * as React from "react";
import { cn } from "@/lib/utils";

type SvgProps = { className?: string };

/** Luminous aurora blobs — a soft wealthy backdrop. */
export function Aurora({ className }: SvgProps) {
  const id = React.useId().replace(/:/g, "");
  return (
    <svg
      viewBox="0 0 600 400"
      fill="none"
      aria-hidden
      preserveAspectRatio="xMidYMid slice"
      className={cn("block", className)}
    >
      <defs>
        <radialGradient id={`${id}-a`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#60a5fa" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-b`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#2563eb" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#2563eb" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-c`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1e293b" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#1e293b" stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}-blur`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="36" />
        </filter>
      </defs>
      <g filter={`url(#${id}-blur)`}>
        <ellipse cx="150" cy="120" rx="180" ry="140" fill={`url(#${id}-a)`} />
        <ellipse cx="470" cy="90" rx="160" ry="130" fill={`url(#${id}-b)`} />
        <ellipse cx="320" cy="320" rx="200" ry="150" fill={`url(#${id}-c)`} />
      </g>
    </svg>
  );
}

/** Refined Vistamaju "V" monogram — layered arcs + chart upstroke. */
export function Monogram({ className }: SvgProps) {
  const id = React.useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 120 120" fill="none" aria-hidden className={cn("block", className)}>
      <defs>
        <linearGradient id={`${id}-s`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="54" stroke="currentColor" strokeOpacity="0.15" strokeWidth="1.5" />
      <circle cx="60" cy="60" r="44" stroke="currentColor" strokeOpacity="0.1" strokeWidth="1" />
      <path
        d="M34 40 L60 84 L86 40"
        stroke={`url(#${id}-s)`}
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M44 52 L56 64 L72 44 L84 50"
        stroke="currentColor"
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx="84" cy="50" r="3" fill={`url(#${id}-s)`} />
    </svg>
  );
}

/** Flowing wealth ribbon — an elegant horizontal section divider. */
export function WaveDivider({ className }: SvgProps) {
  const id = React.useId().replace(/:/g, "");
  return (
    <svg
      viewBox="0 0 1440 120"
      fill="none"
      aria-hidden
      preserveAspectRatio="none"
      className={cn("block", className)}
    >
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#2563eb" stopOpacity="0" />
          <stop offset="50%" stopColor="#2563eb" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#60a5fa" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d="M0 70 C 240 24 480 110 720 66 S 1200 18 1440 64"
        stroke={`url(#${id}-g)`}
        strokeWidth="2"
        fill="none"
      />
      <path
        d="M0 84 C 260 44 520 120 760 80 S 1220 40 1440 78"
        stroke="currentColor"
        strokeOpacity="0.08"
        strokeWidth="1.5"
        fill="none"
      />
    </svg>
  );
}

/** Subtle constellation grid — advisory / network motif. */
export function Constellation({ className }: SvgProps) {
  const id = React.useId().replace(/:/g, "");
  const pts = [
    [40, 60],
    [120, 30],
    [210, 80],
    [300, 40],
    [360, 110],
    [80, 150],
    [180, 170],
    [280, 150],
    [340, 200],
    [140, 230],
  ];
  const lines = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [0, 5],
    [5, 6],
    [6, 7],
    [7, 8],
    [6, 2],
    [5, 9],
  ];
  return (
    <svg viewBox="0 0 400 260" fill="none" aria-hidden className={cn("block", className)}>
      <defs>
        <linearGradient id={`${id}-l`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
      </defs>
      <g stroke={`url(#${id}-l)`} strokeOpacity="0.25" strokeWidth="1">
        {lines.map(([a, b], i) => (
          <line key={i} x1={pts[a][0]} y1={pts[a][1]} x2={pts[b][0]} y2={pts[b][1]} />
        ))}
      </g>
      <g fill={`url(#${id}-l)`}>
        {pts.map((p, i) => (
          <circle key={i} cx={p[0]} cy={p[1]} r={i % 3 === 0 ? 3 : 2} fillOpacity="0.55" />
        ))}
      </g>
    </svg>
  );
}

/** Sparkline — a tiny trend chart from a series of numbers. */
export function Sparkline({
  data,
  className,
  tone = "accent",
}: {
  data: number[];
  className?: string;
  tone?: "accent" | "emerald" | "rose";
}) {
  const id = React.useId().replace(/:/g, "");
  const w = 100;
  const h = 32;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const pts = data.map((d, i) => [
    (i / (data.length - 1 || 1)) * w,
    h - ((d - min) / range) * (h - 4) - 2,
  ]);
  const line = "M" + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" L ");
  const area = `${line} L ${w} ${h} L 0 ${h} Z`;
  const color = tone === "emerald" ? "#10b981" : tone === "rose" ? "#f43f5e" : "#2563eb";
  return (
    <svg
      viewBox="0 0 100 32"
      fill="none"
      aria-hidden
      preserveAspectRatio="none"
      className={cn("block", className)}
    >
      <defs>
        <linearGradient id={`${id}-f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id}-f)`} />
      <path d={line} stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Concentric quarter-arcs — a refined corner flourish. */
export function ConcentricArcs({ className }: SvgProps) {
  const id = React.useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 200 200" fill="none" aria-hidden className={cn("block", className)}>
      <defs>
        <linearGradient id={`${id}-a`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#2563eb" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#60a5fa" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[40, 70, 100, 130, 160].map((r, i) => (
        <path
          key={i}
          d={`M0 ${200 - r} A ${r} ${r} 0 0 1 ${r} 200`}
          stroke={`url(#${id}-a)`}
          strokeWidth="1.5"
          fill="none"
        />
      ))}
    </svg>
  );
}
