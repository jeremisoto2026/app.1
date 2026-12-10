# DESIGN.md — JJXCAPITAL

Visual system for the JJXCAPITAL web app. Source of truth for tokens is `src/index.css`; Tailwind reads them through `tailwind.config.js`.

## Direction: "Comprobante"

Every screen reads like a trade receipt: what happened, with which currency, in what state. The feeling to earn is **seguridad y control** — calm, exact, auditable. Brand carries over only as the name and logo.

Grammar:
- **Hairline rules** separate content; no heavy cards, no glow, no glass.
- **Receipt slips** (`.jjx-receipt`) with a perforated bottom edge (CSS mask) for summaries, payments and sample data.
- **Dotted leaders** (`.jjx-leaders`, label …… value) for key/value rows.
- **Rubber stamps** (`.jjx-stamp` + `-gain` / `-loss` / `-caution` / `-muted` / `-flat`) for state: Conectado, Pendiente, Completada, Solo lectura, plan names.
- **Currency chips** (`.jjx-currency[data-currency]`) keep one fixed color per currency everywhere.
- Amounts, references, TxIDs and hashes are set in mono.

Banned: gradient text, side-stripe accent bars, glassmorphism, colored/offset shadows, bounce easing, eyebrow kickers on every section.

## Tokens

Colors are RGB triplets so Tailwind opacity modifiers work: `rgb(var(--stamp) / 0.2)`.

| Role | Tokens |
|---|---|
| Surfaces | `--canvas`, `--canvas-deep`, `--panel`, `--panel-2`, `--panel-3` |
| Lines | `--rule`, `--rule-strong` |
| Text | `--ink`, `--ink-2`, `--ink-3`, `--ink-4` |
| Accent (stamp-pad violet) | `--stamp`, `--stamp-strong`, `--stamp-soft`, `--stamp-tint`, `--on-stamp` |
| Semantic | `--gain*`, `--loss*`, `--caution*` (base, `-strong`, `-soft`, `-tint`) |

Themes: dark "carbón" is the default; light "papel" via `html[data-jjx-theme="light"]`. Both themes define every token.

Tailwind remap: legacy palette classes still in components resolve to tokens — gray/slate/zinc → neutral scale, purple/violet/indigo/blue/cyan → stamp, green/emerald/teal → gain, red/rose/pink → loss, amber/yellow/orange → caution, `white` → ink, `black` → canvas-deep. New code should use the named classes (`bg-panel`, `text-ink-3`, `border-rule`, `text-gain`…).

## Type

- UI: **Schibsted Grotesk** (self-hosted, `src/assets/fonts/`), `var(--font-sans)`.
- Numbers and references: **Fragment Mono**, `var(--font-mono)`, tabular.
- Minimum text 11.5px; inputs are 16px on mobile to avoid iOS zoom.

## Shape and space

Radii: sm 4 · DEFAULT/md 6 · lg 8 · xl 10 · 2xl 12 · 3xl 16. Shadows are neutral and soft only.

## Components (App.css)

Buttons `.jjx-btn` + `-primary` / `-secondary` / `-ghost` / `-lg` / `-block`; `.jjx-icon-button`; `.jjx-link`. Fields `.jjx-field`, `.jjx-input`, `.jjx-input-wrap`. Notices `.jjx-notice-{gain,loss,caution,info}`. Panels `.jjx-panel`, `.jjx-inset`, `.jjx-empty`, `.jjx-disclaimer`. Page header `.jjx-page-head` (h1 + one line). Screen wrapper `.jjx-screen` handles top bar and mobile bottom-nav spacing.

## Navigation

- Mobile (<768px): fixed bottom bar, 62px + safe area, six tabs with short labels (Inicio, Simular, Arbitrajes, Registrar, Historial, Perfil) and a top indicator on the active tab.
- Desktop (≥768px): 60px top bar with brand, underline indicator; "APIs en solo lectura" status from 1180px.
- Accessible names stay the long labels (Resumen, Simulador, Arbitrajes, Operaciones, Historial, Perfil); active tab has `aria-current="page"`.

## Motion

Short, ease-out (`cubic-bezier(0.22, 1, 0.36, 1)`), 160–360ms. The landing receipt "prints" and its stamp lands once. Auth is a bottom sheet on mobile, centered dialog from 640px. All motion is removed under `prefers-reduced-motion`.
