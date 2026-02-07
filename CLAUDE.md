# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

SHIP is a spaceship cockpit command interface built as a browser app. The aesthetic is TUI-in-a-browser: monospace fonts, CRT scanlines, phosphor-green-on-dark, retro-futuristic minimalism. Think terminal UI rendered in a web browser, not a glossy dashboard.

SHIP is designed for two audiences: humans and agents. The text-command interface is the universal API — the same commands work for both. An agent plays by automating a browser (Playwright, etc.), typing commands into the input, and reading panel text and alerts for feedback. No separate API or protocol needed.

## Commands

```bash
npm run dev          # Start dev server (localhost:3000)
npm run build        # Production build
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit (type checking without emit)
```

### Testing via API

The dev server exposes `POST /api/command` for headless play-testing. Use it to exercise commands without a browser:

```bash
curl -s -X POST http://localhost:3000/api/command \
  -H "Content-Type: application/json" \
  -d '{"command":"scan"}'
```

Returns `{ ok, alerts, state }` — the full ship state plus any new alerts from the command.

## Architecture

### Stack
- **Next.js 15** with App Router, React 19, TypeScript (strict mode + `exactOptionalPropertyTypes`)
- **Effect TS** for state management and service architecture (functional, typed effects)
- **Tailwind CSS v4** with `@tailwindcss/postcss` (not the older plugin format)

### Effect TS Pattern

State management follows Effect's service pattern, not React context or Redux:

- `src/lib/runtime.ts` — Defines `ShipService` (an Effect `Context.Tag`) with a `Layer.scoped` live implementation using `Ref` for state. All ship state mutations flow through this service.
- `src/lib/hooks.ts` — React bridge. A singleton `ManagedRuntime` wraps `ShipServiceLive`. The `useEffectRunner()` hook returns a function to run Effects that require `ShipService`. `useShipState()` subscribes to state via push notifications (no polling).
- `src/lib/useAnimationFrame.ts` — Shared `requestAnimationFrame` hook. Accepts `(callback: (dt: number) => void, active: boolean)`. Caps dt at 0.1s to handle tab-blur. Uses ref for callback to avoid re-subscribing. Used by `Starfield.tsx`.

To add new state or capabilities, extend `ShipState` and `ShipService` in `runtime.ts`, then consume via `useEffectRunner()` in components.

### UI Structure

The cockpit is a grid of `Panel` components inside a `Cockpit` shell:

- `src/components/Cockpit.tsx` — Main layout: StatusBar (top), grid of panels (middle), CommandInput (bottom). Mounts Starfield and JumpFlash overlays, applies power-mode CSS filter (brightness/saturation) to the main panel area with 1s transitions.
- `src/components/Panel.tsx` — Generic container with label header, border styling, and optional column span
- `src/components/CommandInput.tsx` — Terminal-style input with command history (up/down arrows). Commands dispatch to `ShipService` via Effect.
- `src/components/StatusBar.tsx`, `AlertsPanel.tsx` — Individual cockpit instruments
- `src/components/NavigationPanel.tsx` — Compass with smooth rotation (handles 359°→1° wraparound via cumulative angle tracking), engine glow bars (PORT/STBD SVGs, color-tiered by velocity), nav target chevron with distance readout
- `src/components/ShieldsPanel.tsx` — Hex shield diagram (three concentric hexagons with `stroke-dasharray` fill: inner 0–50%, outer 50–100%), segment bar below, critical pulse at ≤25%
- `src/components/SystemsPanel.tsx` — Load bars with glow pulse at 70%+ and amber pulse at 90%+, offline systems get CRT-flicker animation
- `src/components/TrackerPanel.tsx` — Radar with scan sweep wedge (15° arc driven by `scanProgress`), anomaly blips colored by type with pulsing dots and expanding rings, radar-reveal mechanic during active scan
- `src/components/Starfield.tsx` — Full-viewport `<canvas>` behind the cockpit grid (`fixed inset-0 z-0`). ~300 phosphor-green stars with velocity-responsive rendering: static twinkle at rest, drift at low speed, streaks at medium, radial warp at 36+ m/s. Responds to heading for drift direction. Power modes: `offline` = black, `standby` = 30% brightness / no motion.
- `src/components/JumpFlash.tsx` — Full-screen overlay (`fixed inset-0 z-50`). Watches latest alert for "Jump complete" prefix, triggers 600ms green→white→fade CSS animation.

### Design System

Colors and component classes are defined in `src/app/globals.css` using Tailwind v4's `@theme` directive:

- **Colors**: `hull` (darkest bg), `bulkhead`, `panel`, `trim` (borders), `phosphor`/`phosphor-dim`/`phosphor-glow` (green text), `amber`, `alert` (red), `cyan`
- **CSS components**: `.panel`, `.panel-header`, `.glow-text`, `.indicator` (status dots with variants `--amber`, `--alert`)
- **Effects**: CRT scanline overlay via `body::after`, subtle screen flicker animation, plus data-driven animation keyframes: `jumpFlash`, `loadPulse`/`loadPulseFast` (system load glow), `offlineFlicker` (erratic CRT dying), `shieldCritical` (shield hex pulse at ≤25%), `engineFlicker` (thruster bars at high velocity)
- **Font**: IBM Plex Mono loaded via `next/font/google`, set as CSS variable `--font-mono`

### Animation Layer

The cockpit uses data-driven animations — no animation libraries. Pure CSS keyframes, canvas `requestAnimationFrame`, and SVG `<animate>`.

**Visual stack (z-index order):**
1. `Starfield` canvas (`z-0`, `fixed inset-0`) — behind everything
2. Panel grid with opaque `bg-panel` backgrounds — stars show in gaps/margins only
3. `JumpFlash` overlay (`z-50`, `fixed inset-0`) — above panels, below scanlines
4. CRT scanlines (`z-index: 9999`, `body::after`) — on top of everything

**All animation elements use `pointer-events: none`** — they never interfere with input or agent interaction.

**Power mode integration:** Cockpit `<main>` has a CSS filter that transitions over 1s:
- `online` → no filter
- `standby` → `brightness(0.5) saturate(0.5)`
- `offline` → `brightness(0.1) saturate(0)` (near-black)

The Starfield handles power modes independently (black canvas when offline, dim static stars when standby).

**Velocity tiers** (used by Starfield and NavigationPanel engine bars):
| Range | Starfield | Engine Bars |
|-------|-----------|-------------|
| 0 | Static twinkle | Empty |
| 1–15 | Slow drift | phosphor-dim fill |
| 16–35 | Short streaks | phosphor fill |
| 36–50 | Long radial streaks | amber fill + flicker |

**Anomaly blip colors** (TrackerPanel):
| Type | Color |
|------|-------|
| energy-signature | phosphor (#33ff99) |
| debris-field | amber (#ffaa33) |
| distress-signal | alert (#ff3344), fast pulse |
| gravitational-anomaly | cyan (#33ccff) |
| subspace-rift | amber, flicker |
| unknown-contact | phosphor-dim, slow pulse |

### Adding a New Panel

1. Create `src/components/YourPanel.tsx` as a `"use client"` component
2. Use `<Panel label="YOUR LABEL">` as the wrapper
3. If it needs state, use `useEffectRunner()` to call into `ShipService`
4. Add it to the grid in `Cockpit.tsx`

### Adding a New Command

Commands are parsed in `src/components/CommandInput.tsx` in the `execute` function's switch statement. Add a new case with the verb, use `run()` to dispatch Effects to `ShipService`.

**Agent-friendliness checklist** for every new command:

1. Include a query form — calling with no args (or insufficient args) should return current value, not just show usage
2. Use consistent alert message format: `{Subject} set to {value}` for mutations, `{Subject}: {value}` for queries
3. Update `help` output with the new command's syntax
4. Ensure error alerts are parseable (the `[WRN]` prefix is already applied by the alert system)
5. Add the command to the Command Reference table below

## Agent Playability

SHIP is agent-playable by design. This section defines how agents interact with the game and the rules that keep the interface agent-friendly as it evolves.

### Interaction Model

Agents play via browser automation (Playwright, Puppeteer, etc.):

1. **Input**: Type commands into the command input (identified by `placeholder="enter command..."`) and press Enter
2. **Output**: Read alert messages and panel text for feedback. Alerts appear in the Alerts panel as timestamped lines with level prefixes (`[INF]`, `[WRN]`)
3. **State**: Read panel contents to observe ship state (heading, velocity, shields, systems, position)

The browser IS the primary API. The `POST /api/command` endpoint also works for headless agent testing (see Testing via API above).

**Visual overlays (Starfield, JumpFlash) are purely decorative** — all use `pointer-events: none` and `aria-hidden="true"`. They do not wrap or obscure any interactive elements. The DOM structure of panels, inputs, and alert text is unchanged by animations.

### Command Design Rules

These rules keep commands parseable by agents. Follow them for all new and modified commands:

- **Every settable value must be queryable.** If `shields 75` sets shields, then `shields` with no args returns the current value (e.g., `Shields: 75%`).
- **Consistent alert formats.** Mutations: `{Subject} set to {value}`. Queries: `{Subject}: {value}`. Errors: `Usage: {command} <{args}>`.
- **The `help` command documents syntax.** Not just names — include argument patterns so agents can self-discover usage.
- **Unknown commands and bad arguments produce clear errors.** Already done via `[WRN]` alerts with `Unknown command:` or `Usage:` prefixes.
- **The `status` command** dumps full ship state in a single structured, parseable alert. Format: `Status: power={value} heading={az}/{el} velocity={value} shields={value} position={x}/{y}/{z}`. This gives agents a one-command state snapshot instead of reading multiple panels.

### UI Selectors

Key elements agents can locate via `data-testid`:

- **Command input**: `data-testid="command-input"`
- **Status bar**: `data-testid="status-bar"`
- **Panels**: `data-testid="panel-{label}"` (e.g., `panel-navigation`, `panel-shields`, `panel-systems`, `panel-log`, `panel-tracker`)
- **Alerts container**: `data-testid="alerts-container"`
- **Alert messages**: `data-testid="alert-message"` on each message span
- **Alert lines**: Timestamped text lines inside the Alerts panel, prefixed with `[INF]` or `[WRN]`

Prefer `data-testid` selectors over placeholder text or class-based selectors.

## Command Reference

In-game commands entered via the command input:

| Command | Aliases | Syntax | Mutation Output | Query Output |
|---------|---------|--------|-----------------|--------------|
| `power` | — | `power [online\|standby\|offline]` | `Power set to {mode}` | `Power: {mode}` |
| `heading` | `hdg` | `heading [azimuth] [elevation]` | `Heading set to {az}°/{±el}°` | `Heading: {az}/{el}` |
| `velocity` | `vel` | `vel [speed]` | `Velocity set to {v} m/s` | `Velocity: {v}` |
| `shields` | `shd` | `shields [0-100]` | `Shields set to {pct}%` | `Shields: {pct}%` |
| `stop` | `all stop` | `stop` | `All stop` | — |
| `jump` | `jmp` | `jump <x> <y> <z>` | `Jump complete — position {x}/{y}/{z}` | — |
| `pos` | — | `pos` | — | `Position: {x} / {y} / {z}` |
| `nav` | — | `nav <x> <y> <z> [speed]` / `nav clear` | `Nav target set to {x}/{y}/{z} at {speed} m/s` / `Nav target cleared` | `Nav target: {x}/{y}/{z} at {speed} m/s` / `Nav target: none` |
| `scan` | — | `scan [results]` | `Scan: initiated radius={r}` | `Scan: in progress {pct}%` / `Scan: {n} contact(s)` |
| `status` | — | `status` | — | `Status: power={} heading={az}/{el} velocity={} shields={} position={x}/{y}/{z}` |
| `help` | — | `help` | — | Lists all commands with syntax |

## Conventions

- All components are client components (`"use client"`) since the cockpit is inherently interactive
- Text sizes use Tailwind arbitrary values (`text-[0.625rem]`, `text-[0.5rem]`) for the small instrument-label look
- Uppercase + wide letter-spacing (`tracking-[0.2em]`) for labels
- State is immutable — `ShipService.updateState` takes `(s: ShipState) => ShipState`
- `@effect/schema` is deprecated and merged into `effect` — use `import { Schema } from "effect"` if you need schema validation
- Alert messages are the command response channel — keep them parseable, not just human-friendly. Prefer structured text (`Key: value`) over prose
- When in doubt, optimize for agent-parseability. An agent-friendly format is always human-readable; the reverse is not always true
- Animations are data-driven from ship state — no timers or intervals in components. Use `useAnimationFrame` for canvas loops, CSS keyframes for pulsing/flickering, SVG `<animate>` for blip effects
- All visual overlays must be `pointer-events: none` and `aria-hidden="true"` to preserve agent-playability
- Smooth CSS transitions (0.3–0.5s) on state-driven style changes (rotation, fill, color). Avoid jarring jumps.
- Handle angle wraparound (359°→1°) with cumulative rotation tracking, not raw angle values

## Code Quality Standards

"Pre-existing" is not an excuse for warnings or errors. Any existing warning or error in the codebase is unacceptable and should be fixed, not ignored or dismissed.
