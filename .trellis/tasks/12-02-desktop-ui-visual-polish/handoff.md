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

## QA Follow-up Fixes (R3-v2 atop `2d3fbef2d72d62de468f0f3025b3d5c238c6941d`)

Addressed both localized findings from independent exact-SHA QA (`/tmp/qv-ui-polish-r3-qa.A4WHJh/QA-REPORT.md`):

1. **Medium — Unfocused interactive control border WCAG 1.4.11 contrast (`apps/desktop/src/styles.css`)**:
   - Added dedicated `--color-control-border` and `--color-control-border-hover` tokens while preserving subtle `--color-divider` / `--color-border` for decorative card frames and dividers:
     - Light: `--color-control-border: #788596` (**3.75:1** vs `#ffffff` surface, **3.26:1** vs `#eceff4` sidebar, **3.59:1** vs `#f8fafc` subtle surface); hover `#5c697a` (**5.59:1** vs surface).
     - Dark: `--color-control-border: #697589` (**3.66:1** vs `#171c26` surface, **3.89:1** vs `#12161e` sidebar, **3.30:1** vs `#1e2533` subtle surface); hover `#8b99b0` (**5.92:1** vs surface).
   - Applied to shared `select`, text/password/date `input`, `#header-language`, `.panel button`, `.panel .row-management button`, and `.desktop-integration-action`.
2. **Low — Compact Y-axis label rounding (`apps/desktop/src/screens/StatisticsScreen.tsx`, `StatisticsScreen.test.tsx`)**:
   - Updated `formatCompactAxis` to round half-up to the nearest tenth (`(value * 10n + threshold / 2n) / threshold`) with unit-carry rollover normalization (`999_950n -> 1M`, `999_999_999n -> 1B`, `1_284_267n -> 1.3M`, `642_133n -> 642.1K`, `999n -> 999`).
   - Added unit + rendered SVG tests in `StatisticsScreen.test.tsx` confirming `1,284,267` displays `1.3M` and `642.1K`.

## Verification & Artifacts (R3-v2)

- `npm test -- --reporter=dot`: 8 files, 107 tests passed.
- `npm run lint`, `npm run typecheck`, `npm run i18n:check` (293 keys), `npm run build`: all passed.
- Zero non-frontend/contract diff vs `cf1839c185dcc30698a4aa8d4c3483fa31a72a7d` (`git diff --stat cf1839c185dcc30698a4aa8d4c3483fa31a72a7d -- ':!apps/desktop/src' ':!.trellis'` empty; `apps/desktop/src/generated/contracts.ts` untouched).
- Offline Chromium verification & 6 refreshed Light/Dark screenshots (`Settings`, `Activity`, `Connections` at `960x640`, asserting live computed border contrast >= 3.2:1 and Y-axis ticks `["1.3M", "642.1K"]`): `/tmp/qv-ui-polish-r3-v2.UJYkK8/` (`HANDOFF.md`, `browser-qa-r3-v2.mjs`, `launch-isolated-r3-v2.sh`, `*.png`).
- Offline macOS debug Tauri preview binary v2 (`com.quotavista.iapreviewr3`):
  - Path: `target/debug/quotavista-desktop-ui-polish-r3-v2`
  - `codesign -v`: passed
  - SHA-256: `bdda024f9310b27316535f9c723c8602be67b7593c60745dec632c5f4e2050db`

## Explicit Limitations

- Browser screenshots validate renderer layout, theming, control-border contrast, and mock IPC flows only, not native macOS WebKit rendering or OS integrations.
- Independent exact-SHA native macOS click-through and visual QA are performed separately after this handoff.
