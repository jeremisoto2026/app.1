# DESIGN.md — JJXCAPITAL

Visual system for the JJXCAPITAL web app. Source of truth for tokens is `src/index.css`; Tailwind reads them through `tailwind.config.js`.

## Direction: "Midnight" (fintech premium)

A professional fintech workspace: navy surfaces with one solid violet accent, soft depth, and motion that makes the product feel alive without getting in the way. The feeling to earn is **seguridad y control**. Brand: the name JJXCAPITAL and the "JX ascendente" mark.

Principles:
- **Depth, not decoration.** Surfaces are layered navy panels with a 1px top highlight and soft neutral shadows; no colored glows inside the app.
- **One solid accent.** Violet marks what can be pressed and where you are: primary button, current item, links, focus. One primary button per screen; the rest are secondary. Icon tiles are neutral. The violet→cyan gradient belongs to the logo.
- **Numbers in mono** (Fragment Mono, tabular) for amounts, counts and references.
- **Status as pills** (`.jjx-stamp*`): rounded, tinted, with a dot; the "gain" variant pulses softly.
- **Currency chips** (`.jjx-currency[data-currency]`) keep one fixed color per currency everywhere.

## Logo

`public/jjxcapital-mark.svg` (also `favicon.svg`) is a 64×64 navy app tile holding the X of JJX: the falling stroke ends in a J hook (light ink), the rising stroke is a violet→cyan growth line ending in a glowing cyan point. `public/jjxcapital-logo.svg` is the full lockup with the two-tone wordmark (JJX in ink, CAPITAL in ink-3). The mark always keeps its own tile; never recolor the strokes or place it without the tile. Minimum size 16px.

## Tokens

Colors are RGB triplets so Tailwind opacity modifiers work: `rgb(var(--stamp) / 0.2)`.

| Role | Tokens |
|---|---|
| Surfaces | `--canvas`, `--canvas-deep`, `--panel`, `--panel-2`, `--panel-3` |
| Lines | `--rule`, `--rule-strong` |
| Text | `--ink`, `--ink-2`, `--ink-3`, `--ink-4` |
| Accent | `--stamp`, `--stamp-strong`, `--stamp-soft`, `--stamp-tint`, `--on-stamp`, `--accent-2` (cyan, landing only) |
| Semantic | `--gain*`, `--loss*`, `--caution*` (base, `-strong`, `-soft`, `-tint`) |
| Motion | `--ease-out`, `--ease-spring`, `--dur-fast`, `--dur`, `--dur-slow` |
| Layout | `--sidebar-w` (256px), `--sidebar-w-collapsed` (80px), `--mobile-nav-space` |

Themes: dark "Midnight" is the default; light "Daylight" via `html[data-jjx-theme="light"]`. Both themes define every token.

Tailwind remap: legacy palette classes still in components resolve to tokens — gray/slate/zinc → neutral scale, purple/violet/indigo/blue/cyan → accent, green/emerald/teal → gain, red/rose/pink → loss, amber/yellow/orange → caution, `white` → ink, `black` → canvas-deep. New code should use the named classes (`bg-panel`, `text-ink-3`, `border-rule`, `text-gain`…).

## Type

- UI: **Schibsted Grotesk** (self-hosted, `src/assets/fonts/`), `var(--font-sans)`, tight negative tracking on headings.
- Numbers and references: **Fragment Mono**, `var(--font-mono)`, tabular.
- Minimum text 11.5px; inputs are 16px on mobile to avoid iOS zoom.
- Form controls and icon buttons are at least 44px high.
- No small label above a landing heading: the heading speaks for itself.
- Records (Historial, movements) are compact rows inside one panel, never one card per record; on phones each row stacks with its labels.
- Never draw bars that compare amounts in different currencies. Currency chips avoid red and green so they are not read as loss or gain.

## Shape

Radii: sm 6 · DEFAULT/md 8 · lg 10 · xl 12 · 2xl 16 · 3xl 20 (Tailwind); panels use `--radius-lg` (16px), landing cards 20–22px, pills 999px.

## Navigation

- **Desktop ≥1100px:** fixed left sidebar (256px) with brand, "Menú" section, six items in order of use and a tinted sliding highlight; footer shows "APIs en solo lectura", the theme switch and a collapse button (state saved in `localStorage` as `jjx-nav-collapsed`). Collapsed width 80px, icons only.
- **Tablet 768–1099px:** the sidebar is always icons only.
- **Mobile <768px:** floating, blurred pill bar at the bottom with a highlight that slides between tabs (spring easing) and short labels (Inicio, Registrar, Historial, Arbitrajes, Simular, Perfil).
- Accessible names stay the long labels (Resumen, Registrar, Historial, Arbitrajes, Simulador, Perfil); active tab has `aria-current="page"`.
- **Perfil** has three tabs (Cuenta, Conexiones, Plan y pagos); links from Resumen open the matching one.
- **Historial** is one chronological list with a Todas / Compras / Ventas switch; results per arbitrage and export follow it.

## Motion

- **Screen entrance:** each app screen fades in and its blocks rise one after another (60ms stagger, 560ms, ease-out).
- **Landing:** drifting aurora background, staggered hero entrance, 3D-tilted product window whose chart line draws itself and whose orders slide in, floating notification cards, infinite feature marquee (pauses on hover), count-up stats, scroll-reveal sections, cursor spotlight on feature cards, profit bars that grow when revealed, glowing CTA.
- **Micro-interactions:** primary buttons shine on hover and press to 0.97; arrows nudge forward; panels brighten their border; sidebar and pill indicators slide; the close button rotates.
- Everything decorative stops under `prefers-reduced-motion`; scroll reveal only hides content once JavaScript can reveal it again.

## Components (App.css)

Buttons `.jjx-btn` + `-primary` / `-secondary` / `-ghost` / `-lg` / `-block`; `.jjx-icon-button`; `.jjx-link`. Fields `.jjx-field`, `.jjx-input`, `.jjx-input-wrap`. Notices `.jjx-notice-{gain,loss,caution,info}`. Surfaces `.jjx-panel`, `.jjx-receipt` (card with head/rows/foot), `.jjx-inset`, `.jjx-empty`, `.jjx-disclaimer`. Page header `.jjx-page-head`. Screen wrapper `.jjx-screen` handles sidebar and mobile-bar spacing.
