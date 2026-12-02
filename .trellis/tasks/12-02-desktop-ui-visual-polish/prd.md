# PRD: Desktop UI Visual & Craft Polish (Round 3)

## Context

- Base commit: `cf1839c185dcc30698a4aa8d4c3483fa31a72a7d`
- Parent task: `.trellis/tasks/12-02-desktop-ia-redesign/`
- Scope: Frontend-only visual, ergonomic, and layout polish under `apps/desktop/src/**` and `apps/desktop/index.html`. Zero Rust/backend, generated IPC contract, Cargo, npm dependency, auth, or live-provider changes.

## Problem Statement

Visual review of `cf1839c` on native macOS and Chromium (light/dark, `en`/`zh-CN`, `960x640`, `760x520`, `1360x900`) found six high-impact visual and craft defects:

1. **Shell & Chrome**: Programmatic focus on `<main>` after sidebar clicks triggers a full-viewport blue `:focus-visible` box in WebKit/Tauri; a redundant top header wastes ~60px of height on `960x640`; raw OS `<select>` and stray floating demo banner degrade desktop polish.
2. **Dark Mode Inversion & Elevation**: Dark mode cards (`#17191d`) are darker than the canvas (`#212429`), producing sunken, low-hierarchy surfaces.
3. **Overview Telemetry**: Capacity cards lack visual hierarchy, quota ratio readings lack a safe visual progress bar, `"stale"` is lowercased, and `<details>` renders a raw default triangle.
4. **Activity Visualization**: Filter bar is oversized, `"Data as of ... Provisional —"` runs together visually, coverage banner looks harsh, and `LaneChart` renders oversized flat bars with no gridlines or hover readout.
5. **Connections Density & Actions**: Cards are vertically bloated (with `Rename` occupying its own line), dataset health lacks semantic dot encoding, and row actions appear as floating unstyled text buttons.
6. **Settings Layout Balance**: A 3-card 2-column grid leaves an empty bottom-right gap, and `DesktopIntegration` uses an unaligned `<footer>` top border rather than matching the grouped settings card aesthetic.

## Non-Negotiable Honesty & Quality Invariants

- Never render unknown or unavailable values as zero.
- Never render a quota progress bar when a ratio value is unavailable.
- Keep OpenRouter account balance strictly separate from per-key budget and spend.
- Preserve exact OpenRouter manual refresh admission, polling, cooldown, and same-operation `Check refresh status` guard.
- Maintain 100% bilingual parity (`en.json` and `zh-CN.json`), WCAG AA contrast in light and dark modes, full keyboard accessibility, and unmistakable synthetic-demo labeling.
- Never use real credentials or contact live providers.
