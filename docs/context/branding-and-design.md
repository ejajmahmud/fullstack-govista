# Branding & Design System

## Wordmark (Phase 1)

Text only. No image asset yet.

```
govista
```

- Lowercase, single word.
- Typeface: **Inter** (or Geist as alternative). Self-host via `next/font` for performance + privacy.
- Weight: **600 (semibold)** for the wordmark in nav, **700 (bold)** at hero / large display sizes.
- Tracking: tight, `tracking-tight`.
- Color: `text-ocean-700` on light surfaces, `text-ocean-200` on dark surfaces.

A single `<Logo>` component (`components/brand/Logo.tsx`) renders this. When a real logo lands later, swap the component body — every consumer benefits without prop changes.

## Color palette — "ocean blue"

The primary scale runs from sea-foam → deep ocean:

| Token | Hex | Usage |
|---|---|---|
| `ocean-50` | `#f0f9ff` | page bg tint, subtle hover |
| `ocean-100` | `#e0f2fe` | card bg tint, focus ring fill |
| `ocean-200` | `#bae6fd` | dividers on tinted bg, badge bg |
| `ocean-300` | `#7dd3fc` | hover / active for soft buttons |
| `ocean-400` | `#38bdf8` | links on light, accent fills |
| `ocean-500` | `#0ea5e9` | **primary** — primary CTA, focus ring |
| `ocean-600` | `#0284c7` | primary hover / pressed state |
| `ocean-700` | `#0369a1` | wordmark on light, headings on tinted bg |
| `ocean-800` | `#075985` | dark navigation bg |
| `ocean-900` | `#0c4a6e` | dark surfaces |
| `ocean-950` | `#082f49` | deepest accent, dark mode bg base |

Neutrals: Tailwind `slate` (cool gray, pairs naturally with ocean blue).

Semantic accents (use sparingly; map to existing palettes):
- Success → Tailwind `emerald-500/600`
- Warning → Tailwind `amber-500/600`
- Danger → Tailwind `rose-500/600`
- Info → `ocean-500/600` (we don't double-up info with primary; reuse intentional)

## Tailwind config (when scaffold lands)

```ts
// tailwind.config.ts
import type { Config } from "tailwindcss"

const config: Config = {
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ocean: {
          50:  "#f0f9ff",
          100: "#e0f2fe",
          200: "#bae6fd",
          300: "#7dd3fc",
          400: "#38bdf8",
          500: "#0ea5e9",
          600: "#0284c7",
          700: "#0369a1",
          800: "#075985",
          900: "#0c4a6e",
          950: "#082f49",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
}
export default config
```

## shadcn/ui theme — CSS variables

shadcn drives its component palette through HSL CSS variables. Override them so all shadcn primitives (Button, Card, Input, etc.) use ocean blue out of the box.

```css
/* styles/globals.css */
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  :root {
    /* Light mode */
    --background: 0 0% 100%;
    --foreground: 217 33% 17%;            /* slate-800-ish */

    --card: 0 0% 100%;
    --card-foreground: 217 33% 17%;

    --popover: 0 0% 100%;
    --popover-foreground: 217 33% 17%;

    --primary: 199 89% 48%;               /* ocean-500 */
    --primary-foreground: 0 0% 100%;

    --secondary: 204 94% 94%;             /* ocean-100 */
    --secondary-foreground: 199 88% 32%;  /* ocean-700 */

    --muted: 210 40% 96%;                 /* slate-100 */
    --muted-foreground: 215 16% 47%;      /* slate-500 */

    --accent: 200 100% 88%;               /* ocean-200 */
    --accent-foreground: 199 88% 32%;     /* ocean-700 */

    --destructive: 0 84% 60%;             /* rose-500 */
    --destructive-foreground: 0 0% 100%;

    --border: 214 32% 91%;                /* slate-200 */
    --input: 214 32% 91%;
    --ring: 199 89% 48%;                  /* ocean-500 */

    --radius: 0.5rem;
  }

  .dark {
    --background: 215 60% 6%;             /* ocean-950 deepened */
    --foreground: 200 100% 95%;

    --card: 217 50% 9%;
    --card-foreground: 200 100% 95%;

    --popover: 217 50% 9%;
    --popover-foreground: 200 100% 95%;

    --primary: 199 89% 48%;               /* ocean-500 */
    --primary-foreground: 0 0% 100%;

    --secondary: 217 33% 17%;
    --secondary-foreground: 200 100% 90%;

    --muted: 217 33% 17%;
    --muted-foreground: 215 20% 65%;

    --accent: 217 33% 17%;
    --accent-foreground: 200 100% 90%;

    --destructive: 0 63% 31%;
    --destructive-foreground: 0 0% 98%;

    --border: 217 33% 17%;
    --input: 217 33% 17%;
    --ring: 199 89% 48%;
  }
}
```

## Typography

| Use | Class set |
|---|---|
| Page title | `text-3xl md:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50` |
| Section title | `text-2xl font-semibold tracking-tight` |
| Subtitle / lead | `text-lg text-slate-600 dark:text-slate-400` |
| Body | `text-base text-slate-700 dark:text-slate-300` |
| Caption / muted | `text-sm text-slate-500` |

## Surfaces & layering

- App background: white in light, `ocean-950` in dark.
- Card: white / `ocean-900`. Border: `border-slate-200` / `border-slate-800`.
- Sidebar (admin + dashboard): `bg-slate-50` / `bg-slate-900`. Active nav item: `bg-ocean-100 text-ocean-700` / `bg-ocean-900/40 text-ocean-200`.
- Primary CTA: shadcn `<Button>` default variant (uses `--primary` = ocean-500).
- Secondary CTA: `variant="secondary"` (uses ocean-100/700 pairing).
- Outline / ghost CTAs: keep neutral, no ocean accent.

## Iconography

- Library: **lucide-react** (default with shadcn).
- Stroke width: 1.75 (slightly thicker than default 2 for polish).
- Size: `w-4 h-4` inline, `w-5 h-5` for buttons, `w-6 h-6` for headers.

## Imagery

- KYC and product images stored under `storage/` (gitignored).
- Default product placeholder (when admin hasn't uploaded) is a CSS gradient using ocean palette + initials of the package name.

## Accessibility

- All interactive elements MUST hit WCAG AA contrast (4.5:1 for body, 3:1 for large/UI).
- The default `ocean-500` on white passes AA for large text. For small text use `ocean-600` minimum.
- Focus ring: visible always (no `outline-none` without a replacement). shadcn defaults already do this; keep them.
- Form errors: red text + icon, never color-only.
