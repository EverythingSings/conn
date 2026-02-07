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

## Architecture

### Stack
- **Next.js 15** with App Router, React 19, TypeScript (strict mode + `exactOptionalPropertyTypes`)
- **Effect TS** for state management and service architecture (functional, typed effects)
- **Tailwind CSS v4** with `@tailwindcss/postcss` (not the older plugin format)

### Effect TS Pattern

State management follows Effect's service pattern, not React context or Redux:

- `src/lib/runtime.ts` — Defines `ShipService` (an Effect `Context.Tag`) with a `Layer.scoped` live implementation using `Ref` for state. All ship state mutations flow through this service.
- `src/lib/hooks.ts` — React bridge. A singleton `ManagedRuntime` wraps `ShipServiceLive`. The `useEffectRunner()` hook returns a function to run Effects that require `ShipService`. `useShipState()` polls the service for state.

To add new state or capabilities, extend `ShipState` and `ShipService` in `runtime.ts`, then consume via `useEffectRunner()` in components.

### UI Structure

The cockpit is a grid of `Panel` components inside a `Cockpit` shell:

- `src/components/Cockpit.tsx` — Main layout: StatusBar (top), grid of panels (middle), CommandInput (bottom)
- `src/components/Panel.tsx` — Generic container with label header, border styling, and optional column span
- `src/components/CommandInput.tsx` — Terminal-style input with command history (up/down arrows). Commands dispatch to `ShipService` via Effect.
- `src/components/StatusBar.tsx`, `SystemsPanel.tsx`, `NavigationPanel.tsx`, `ShieldsPanel.tsx`, `AlertsPanel.tsx` — Individual cockpit instruments

### Design System

Colors and component classes are defined in `src/app/globals.css` using Tailwind v4's `@theme` directive:

- **Colors**: `hull` (darkest bg), `bulkhead`, `panel`, `trim` (borders), `phosphor`/`phosphor-dim`/`phosphor-glow` (green text), `amber`, `alert` (red), `cyan`
- **CSS components**: `.panel`, `.panel-header`, `.glow-text`, `.indicator` (status dots with variants `--amber`, `--alert`)
- **Effects**: CRT scanline overlay via `body::after`, subtle screen flicker animation
- **Font**: IBM Plex Mono loaded via `next/font/google`, set as CSS variable `--font-mono`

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

No separate API exists. The browser IS the API.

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

## Code Quality Standards

"Pre-existing" is not an excuse for warnings or errors. Any existing warning or error in the codebase is unacceptable and should be fixed, not ignored or dismissed.
