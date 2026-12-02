# Desktop UI Visual & Craft Polish (Round 3) — Handoff

## Scope & Frozen Base

- **Frozen base commit**: `cf1839c185dcc30698a4aa8d4c3483fa31a72a7d`
- **Branch**: `jondong/ui-polish-r3`
- **Hard boundaries upheld**: Frontend-only polish under `apps/desktop/src/**` and `.trellis/tasks/12-02-desktop-ui-visual-polish/**`. Zero Rust/backend, generated IPC contract (`apps/desktop/src/generated/contracts.ts`), Cargo, npm dependency, auth, or live-provider changes.

## Summary of Visual & Ergonomic Changes

1. **Shell & Focus Fix**: Replaced the redundant top bar with a cohesive full-height `13.25rem` desktop sidebar rail (`App.tsx`, `styles.css`), pinned custom-styled language select (`#header-language`) and amber synthetic-demo card to the sidebar footer, suppressed the full-viewport focus rectangle on programmatic `#main-content` focus while keeping keyboard `:focus-visible` rings on interactive elements, and collapsed cleanly to a compact 2-row top bar at `<= 49rem` (`760x520`).
2. **True Light & Dark Mode Elevation**: Fixed dark mode surface inversion so cards (`#171c26`) sit cleanly above canvas (`#0d1015`) and sidebar (`#12161e`) with WCAG AA semantic tokens, crisp hairline borders, Apple/Inter typography, `tabular-nums`, and custom inline SVG `<select>` chevrons.
3. **Overview**: Refined 2-column capacity hero cards with provider monograms, dotted semantic pills (capitalized `"Stale"`), safe horizontal quota progress bar for valid numeric ratios only, clean unavailable indicators, emerald `All clear` state, and chevron-styled collapsible `Data details` with monospace scope pills.
4. **Activity**: Single-row filter + range/as-of toolbar, separated `Provisional` pill, rounded amber coverage callout with icon, compact `Recorded tokens` KPI strip, rebuilt SVG `LaneChart` (dashed scale gridlines, compact upper Y-axis labels without fabricating `"0"`, capped rounded-top gradient bars, diagonal-striped partial bars, dashed unavailable gap slots, interactive hover/focus readout with exact unrounded values, visually-hidden accessible `<figcaption>`), and borderless-outer `Per-plan breakdown` table.
5. **Connections**: Compact scannable cards (inline alias + `Rename`, semantic lifecycle pills, dotted dataset health rows, primary-tinted `Refresh now` / `Check refresh status` with icon and inline chip, real secondary action buttons) preserving 100% of the OpenRouter manual refresh state machine and secret-clearing behavior.
6. **Settings & Desktop Integration**: Balanced single-column macOS System Settings grouped stack (`max-width: 48rem`) with aligned rows, emerald save confirmation pill, unified `DesktopIntegration` card with semantic capability dots, and compact `Prototype limits` info card.

## Verification & Artifacts

- `npm test -- --reporter=dot`: 8 files, 106 tests passed.
- `npm run lint`, `npm run typecheck`, `npm run i18n:check` (293 keys), `npm run build`: all passed.
- Chromium QA driver & 21 screenshots (Light/Dark, `en`/`zh-CN`, `960x640`, `760x520`, `1360x900`; 0 errors, 0 overflows, 0 external requests): `/tmp/qv-ui-polish-r3.Ya7hWI/` (`HANDOFF.md`, `browser-qa-r3.mjs`, `launch-isolated-r3.sh`, `*.png`).
- Offline macOS debug Tauri preview binary (`com.quotavista.iapreviewr3`):
  - Path: `target/debug/quotavista-desktop-ui-polish-r3`
  - `codesign -v`: passed
  - SHA-256: `efbaf5d114b11f95cb9f5e1d9157115c06d830e2306b585b7e73216702b8954b`

## Explicit Limitations

- Browser screenshots validate renderer layout, theming, and mock IPC flows only, not native macOS WebKit rendering or OS integrations.
- Independent exact-SHA native macOS click-through and visual QA are performed separately after this handoff.
