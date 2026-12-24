# DESIGN.md — JJXCAPITAL

Visual system for the JJXCAPITAL web app. Source of truth for tokens is `src/index.css`; Tailwind reads them through `tailwind.config.js`.

## Direction: "Night blue and gold" (trading workspace)

A professional workspace for P2P traders: navy surfaces, blue for data and selection, and gold kept for the main action and the brand. It should sit naturally next to Binance and Bybit without copying either one. Gold stands out because it is scarce. The feeling to earn is **seguridad y control**.

Principles:
- **Figures first.** Amounts are the largest and brightest thing on a screen. Tables beat cards; numeric columns align right.
- **Two accents with separate jobs.** Blue marks icons, the active section, links, focus and the chart line. Gold marks the primary button, the hero line (dark theme), the Pro plan and the logo. Green is gain or purchase, red is loss or sale, amber is caution; neither blue nor gold ever means profit or loss.
- **Exchange colors are tags only.** Binance yellow and Bybit orange appear only on their small marks (diamond, dot, BN/BY). JJXCAPITAL is not an official product of either.
- **One primary button per screen.** Flat gold (`--action`) with dark text in both themes. Everything else is secondary.
- **Explain on demand.** Method notes live in `.jjx-more` ("Cómo se calculan estas cifras"), not in permanent paragraphs.
- **Depth from surfaces.** Navy steps, a thin rule and a lit top edge. One soft blue light sits behind the page. No metallic gradients, no gold glows (they turn brown on dark), no floating objects, no cards inside cards.

## Logo

An X whose rising leg is a J: the two letters of the name, and a line that goes up. Dark tile, white X, gold J and a thin gold edge. Flat, no gradient. The same version works on dark and light: tile `#131B33`, X `#FFFFFF`, J and edge `#FFCD3C`. The favicon and the iOS icon have no edge.

Inside the app use `src/components/BrandMark.js`.

- `public/jjxcapital-mark.svg` (light backgrounds) and `jjxcapital-mark-dark.svg` (dark backgrounds): the mark, for 28px and up.
- `public/favicon.svg`: heavier cut of the same mark for 16–32px. `public/apple-touch-icon.png` is square; iOS rounds it.
- `public/jjxcapital-logo.svg` (light backgrounds) and `jjxcapital-logo-dark.svg` (dark backgrounds): mark plus name, letters outlined.

The name is set as **JJX** in weight 800 and CAPITAL in 500, dimmer, with 0.01em tracking. Never recolor the mark, add effects or separate the X from the tile. Minimum size 16px.

## Tokens

Colors are RGB triplets so Tailwind opacity modifiers work: `rgb(var(--gain) / 0.13)`.

| Role | Tokens |
|---|---|
| Surfaces | `--canvas`, `--canvas-deep`, `--panel`, `--panel-2`, `--panel-3` |
| Lines | `--rule`, `--rule-strong` |
| Text | `--ink`, `--ink-2`, `--ink-3`, `--ink-4` |
| Action | `--action`, `--on-action` |
| Blue | `--accent`, `--accent-deep`, `--on-accent` (fills, lines, light), `--stamp*` (blue that is readable as text in each theme) |
| Gold | `--action` (buttons, Pro edge), `--gold` (gold icons), `--headline` (hero line: gold on dark, blue on light, where gold is not readable) |
| Semantic | `--gain*`, `--loss*`, `--caution*` (base, `-strong`, `-soft`, `-tint`) |
| Motion | `--ease-out`, `--ease-in-out`, `--ease-spring`, `--dur-fast`, `--dur`, `--dur-slow` |
| Layout | `--sidebar-w` (220px), `--sidebar-w-collapsed` (72px), `--mobile-nav-space` |

Caution is orange so it is never confused with gold. Dark is the default theme; light via `html[data-jjx-theme="light"]`. Both define every token. Body text keeps at least 4.5:1 contrast in both.

Tailwind remap: legacy palette classes resolve to tokens. Gray/slate/zinc → neutral scale; purple/violet/indigo/blue/sky/cyan/fuchsia → neutral `note` ramp; green/emerald/teal → gain; red/rose/pink → loss; amber/yellow/orange → caution. New code should use the named classes (`bg-panel`, `text-ink-3`, `border-rule`, `text-gain`…).

## Type

- **Schibsted Grotesk** (self-hosted) for everything, figures included. Do not add `tabular-nums` to it: that feature separates the decimal comma.
- **Fragment Mono** only for order IDs, keys and wallet addresses.
- Minimum text 11.5px; inputs are 16px on mobile to avoid iOS zoom.
- No small label above a heading and no uppercase labels.
- Decimals use a comma, thousands a point.

## Shape

Radii are small: 4px for controls inside a group, 6px for buttons and inputs, 8px for panels. Only avatars and count markers are round. Form controls and icon buttons are at least 44px high (main buttons 42px on desktop).

## Navigation

- **Desktop ≥1100px:** fixed sidebar, six items, blue sliding highlight with a side bar; footer with "APIs en solo lectura", theme and collapse (state in `localStorage` as `jjx-nav-collapsed`).
- **Tablet 768–1099px:** sidebar with icons only.
- **Mobile <768px:** tab bar attached to the bottom edge with short labels.
- Accessible names stay the long labels; the active item has `aria-current="page"`.

## Screens

- **Resumen:** key figures, then the profit chart and the latest eight operations; beside them, arbitrages in progress with their result, exchanges and Pro. With no operations, "Empieza tu registro" replaces the table.
- **Profit chart:** realized profit accumulated, one currency at a time, 30 days or everything. Stepped blue line (profit only moves when a sale closes), zero always on the axis, tooltip by mouse, touch or arrow keys, and a hidden table for screen readers. Its totals must match the key figures; undated sales are declared.
- **Registrar:** three groups (Operación, Importes, Detalles opcionales) and a side panel that stays in view: what you receive, balance before → after, errors and the save button. Currencies come from the arbitrage and are never asked twice.
- **Historial:** two underlined views (Operaciones, Resultado por arbitraje). Kind tabs, search and Filtros in one bar; active filters stay visible as removable chips. Export opens a dialog. Records are compact rows in one panel, never a card each.
- **Arbitrajes:** list with each result, split into En curso and Terminados (a select below 1024px). The detail opens with result and ROI, then supporting figures, then one table of movements. Creating happens in a dialog.
- **Simulador:** Capital, then Precios y comisiones; the result updates as you type and shows each step and the break-even selling price. No submit button.
- **Perfil:** settings layout, sections beside the content (tabs on phones): Cuenta, Conexiones, Plan y pagos. Usage is one table, not three cards.

One primary (gold) button per screen; the rest are secondary.

## Icons

One family, Phosphor, exported from `src/components/ui/icons.js`: two-tone for things, bold for controls. Blue in tiles and headings, ink outline with a blue fill elsewhere; the Pro crown is gold; inside buttons, notices and status badges the fill follows the text color. `.jjx-tile` frames an icon that names a figure or a feature. `src/components/ui/marks.js` holds `CoinPair`, `ExchangeName`, `LiveDot`, `DrawnCheck`, `RateRing` and `Spark`. Each currency has its own line and scale; never draw two currencies on one scale.

## Motion

Motion explains a change or confirms an action. It never delays work: everything is clickable as soon as it is visible.

| Moment | Motion |
|---|---|
| Opening a screen | Blocks rise 16px in one wave with shrinking gaps (0/40/70/90ms, 360ms) |
| First Resumen of the visit | Figures count up once (650ms); returning shows them at once |
| Profit chart | The line draws once (1100ms) when it appears or its currency or period changes |
| Loading a screen | Skeleton with the shape of the page |
| Tabs and Compra/Venta | `TabIndicator` slides to the selection (260ms) and can be interrupted |
| Sidebar | Highlight slides to the item (280ms) |
| Theme | Page crossfade (260ms) where the browser supports it |
| Sale detail, "Cómo se calculan…" | Short unfold (200–240ms) |
| Buttons | Press to 0.97; trailing arrow moves 3px |
| Resumen | Icons pop and the latest rows fade in once (under 500ms in all) |
| Saving an operation | The tick draws itself |
| Landing, first screen | Headline words rise; the product window lands leaning back, its chart draws, then the two chips arrive (1.8s in all). It straightens as the page scrolls and leans to the pointer |
| Landing, sections | Each block rises once; its picture plays once as it arrives (rows, slider, ticks, bars, closing line) and answers to hover |
| Landing, loops | Only what keeps arriving: new orders in the window, pulses along the wires, the moving strip and the live dots |

Rules: only the latest rows of Resumen are staggered, never Historial; tab content appears at once; loops belong to the landing (`src/live.css`): they stop off screen, with the "Pausar animaciones" button and under reduced motion. Inside the app a pulse repeats a few times and stops. Under `prefers-reduced-motion` movement, delays and counting are removed. Shared code is in `src/components/ui/motion.js`. Avoid endless scaling loops: they stalled Chrome on older graphics cards.

## Components (App.css)

Buttons `.jjx-btn` + `-primary` / `-secondary` / `-ghost` / `-lg` / `-block`; `.jjx-icon-button`; `.jjx-link`. Fields `.jjx-field`, `.jjx-input`, `.jjx-input-wrap`. Tabs `.jjx-tabs` with `<TabIndicator />` as first child. Notices `.jjx-notice-{gain,loss,caution,info}`. Surfaces `.jjx-panel`, `.jjx-inset`, `.jjx-empty`, `.jjx-disclaimer`. Status `.jjx-stamp*`, `.history-kind`. Details on demand `.jjx-more`. Page header `.jjx-page-head`. Screen wrapper `.jjx-screen` handles sidebar and tab-bar spacing.
