import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "1rem",
      screens: { "2xl": "1280px" },
    },
    extend: {
      colors: {
        // ── Brand: refined navy (private-banking feel) ───────────────────
        navy: {
          50: "#f5f7fa",
          100: "#e4e9f0",
          200: "#c5cfdd",
          300: "#9bacc4",
          400: "#6e85a7",
          500: "#506a8d",
          600: "#3d5374",
          700: "#33445f",
          800: "#2d3a50",
          900: "#1e293b",
          950: "#0f172a",
        },
        // Accent — only used for primary CTAs + key highlights
        accent2: {
          50: "#eff6ff",
          100: "#dbeafe",
          200: "#bfdbfe",
          300: "#93c5fd",
          400: "#60a5fa",
          500: "#3b82f6",
          600: "#2563eb",
          700: "#1d4ed8",
          800: "#1e40af",
          900: "#1e3a8a",
        },
        // Legacy ocean kept temporarily as alias so unrefactored pages
        // still render. Eventually all references become navy/accent2.
        ocean: {
          50: "#f5f7fa",
          100: "#e4e9f0",
          200: "#c5cfdd",
          300: "#9bacc4",
          400: "#60a5fa",
          500: "#3b82f6",
          600: "#2563eb",
          700: "#1d4ed8",
          800: "#1e40af",
          900: "#1e3a8a",
          950: "#172554",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: [
          "var(--font-mono)",
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "monospace",
        ],
      },
      fontSize: {
        // Tighter display sizes, larger jump for hierarchy
        "display-xl": ["3.5rem", { lineHeight: "1.02", letterSpacing: "-0.03em", fontWeight: "700" }],
        "display-lg": ["2.5rem", { lineHeight: "1.1", letterSpacing: "-0.025em", fontWeight: "700" }],
        "display": ["2rem", { lineHeight: "1.15", letterSpacing: "-0.02em", fontWeight: "700" }],
        "display-sm": ["1.5rem", { lineHeight: "1.2", letterSpacing: "-0.015em", fontWeight: "600" }],
        // Eyebrow — uppercase tracked section labels
        "eyebrow": ["0.6875rem", { lineHeight: "1", letterSpacing: "0.18em", fontWeight: "600" }],
      },
      letterSpacing: {
        tightest: "-0.04em",
        eyebrow: "0.18em",
      },
      borderRadius: {
        // Slightly tighter corners for a more architectural feel
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      boxShadow: {
        // Hairline elevation; less drop, more border
        xs: "0 1px 0 0 rgb(15 23 42 / 0.04)",
        soft: "0 1px 2px 0 rgb(15 23 42 / 0.04), 0 1px 1px 0 rgb(15 23 42 / 0.02)",
        card: "0 0 0 1px rgb(228 228 231 / 0.6), 0 1px 2px 0 rgb(15 23 42 / 0.03)",
        // ── Elevation ladder (private-wealth, soft + layered) ──────────────
        e1: "0 1px 2px -1px rgb(15 23 42 / 0.06), 0 1px 3px -1px rgb(15 23 42 / 0.05)",
        e2: "0 4px 12px -2px rgb(15 23 42 / 0.08), 0 2px 6px -3px rgb(15 23 42 / 0.06)",
        e3: "0 20px 40px -12px rgb(15 23 42 / 0.18), 0 8px 18px -8px rgb(15 23 42 / 0.10)",
        lift: "0 16px 32px -12px rgb(15 23 42 / 0.16), 0 4px 10px -6px rgb(15 23 42 / 0.08)",
        glow: "0 0 0 1px rgb(37 99 235 / 0.22), 0 8px 26px -8px rgb(37 99 235 / 0.38)",
        // ── Claymorphism (premium navy clay — soft inflated, double shadow) ──
        clay: "0 18px 40px -16px rgb(15 23 42 / 0.22), 0 6px 14px -8px rgb(15 23 42 / 0.10), inset 0 2px 1px rgb(255 255 255 / 0.95), inset 0 -12px 20px -12px rgb(37 99 235 / 0.12)",
        "clay-sm": "0 10px 24px -12px rgb(15 23 42 / 0.16), inset 0 1px 1px rgb(255 255 255 / 0.9), inset 0 -7px 12px -9px rgb(37 99 235 / 0.10)",
        "clay-lift": "0 28px 56px -18px rgb(15 23 42 / 0.28), 0 10px 20px -10px rgb(15 23 42 / 0.12), inset 0 2px 1px rgb(255 255 255 / 0.95), inset 0 -12px 20px -12px rgb(37 99 235 / 0.14)",
        "clay-accent": "0 16px 32px -10px rgb(37 99 235 / 0.50), inset 0 2px 1px rgb(255 255 255 / 0.45), inset 0 -9px 16px -7px rgb(15 23 42 / 0.35)",
        "clay-navy": "0 22px 46px -18px rgb(15 23 42 / 0.58), inset 0 2px 1px rgb(255 255 255 / 0.12), inset 0 -13px 22px -11px rgb(0 0 0 / 0.45)",
        "clay-inset": "inset 0 2px 6px rgb(15 23 42 / 0.10), inset 0 -1px 1px rgb(255 255 255 / 0.7)",
        // ── Elegant glassmorphism (wealthy, luminous) ──────────────────────
        glass: "0 12px 40px -12px rgb(15 23 42 / 0.18), 0 4px 12px -6px rgb(15 23 42 / 0.08), inset 0 1px 0 rgb(255 255 255 / 0.8), inset 0 0 0 1px rgb(255 255 255 / 0.35)",
        "glass-sm": "0 8px 24px -10px rgb(15 23 42 / 0.14), inset 0 1px 0 rgb(255 255 255 / 0.7)",
        "glass-navy": "0 18px 44px -16px rgb(15 23 42 / 0.45), inset 0 1px 0 rgb(255 255 255 / 0.12)",
        "glass-glow": "0 14px 34px -10px rgb(37 99 235 / 0.40), inset 0 1px 0 rgb(255 255 255 / 0.35)",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-150% 0" },
          "100%": { backgroundPosition: "150% 0" },
        },
        "reveal-up": {
          "0%": { opacity: "0", transform: "translateY(14px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-8px)" },
        },
        "pulse-ring": {
          "0%": { transform: "scale(1)", opacity: "0.55" },
          "70%, 100%": { transform: "scale(2.6)", opacity: "0" },
        },
        "draw-line": {
          "0%": { strokeDashoffset: "1" },
          "100%": { strokeDashoffset: "0" },
        },
        "marquee-x": {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
      },
      animation: {
        shimmer: "shimmer 1.8s ease-in-out infinite",
        "reveal-up": "reveal-up 0.5s cubic-bezier(0.23,1,0.32,1) both",
        float: "float 7s ease-in-out infinite",
        "pulse-ring": "pulse-ring 2.6s cubic-bezier(0.23,1,0.32,1) infinite",
        "draw-line": "draw-line 1.6s cubic-bezier(0.23,1,0.32,1) forwards",
        "marquee-x": "marquee-x 40s linear infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate"), require("@tailwindcss/typography")],
};

export default config;
