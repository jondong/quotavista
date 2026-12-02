# Design: Desktop UI Visual & Craft Polish (Round 3)

## Visual System (UI-01 Token Discipline)

- **3-tier surface elevation**:
  - Light: `--color-canvas` (`#f5f6f8`) < `--color-sidebar` (`#eceff3`) < `--color-surface` (`#ffffff`), hairline borders (`rgba(15, 23, 42, 0.08)`), subtle dual-layer card shadows.
  - Dark: `--color-canvas` (`#0d1015`) < `--color-sidebar` (`#12161e`) < `--color-surface` (`#171c26`) < `--color-surface-subtle` (`#1e2533`), crisp top-edge inset highlights, WCAG AA-verified semantic tokens.
- **Typography**: System Apple/Inter stack with `-webkit-font-smoothing: antialiased` and strict `font-variant-numeric: tabular-nums` on all KPI numbers, timestamps, and tables.
- **Controls**: Custom-styled `<select>` (inline SVG chevron) and `<input>` with unified 36px height, subtle shadows, and crisp focus rings.

## Shell & Screens

1. **Desktop Sidebar Rail (`App.tsx`)**: Full-height 2-column layout (`13.25rem` sidebar + scrollable workspace canvas). Sidebar holds brand lockup, 4-item navigation rail, and bottom-pinned language switcher (`id="header-language"`) + rounded amber synthetic-demo status card. Programmatic container focus suppresses the full-viewport outline while keeping interactive `:focus-visible` rings intact. Narrow viewports (`<= 49rem`) collapse to a compact top bar without horizontal overflow.
2. **Overview (`OverviewScreen.tsx`)**: Executive 2-column capacity cards with provider monogram badges, semantic dotted status pills (properly capitalized `"Stale"`), safe horizontal quota meter for numeric ratio metrics, clean unavailable empty slots, structured attention rows (emerald all-clear state when empty), and styled chevron collapsible `Data details` with monospace scope pills.
3. **Activity (`StatisticsScreen.tsx`)**: Compact single-row filter + range/as-of/provisional toolbar, rounded amber callout for partial/missing coverage, compact `Recorded tokens` hero KPI, rebuilt SVG `LaneChart` with dashed gridlines, compact upper Y-axis labels (never rendering a fake `"0"` tick), capped rounded-top bars, striped/faded partial bars, dashed unknown slots, hover/focus readout bar, accessible visually-hidden `<figcaption>`, and clean horizontal-divider breakdown table.
4. **Connections (`ConnectionsScreen.tsx`)**: Compact scannable cards with inline alias + `Rename` on one row, semantic lifecycle pills, dotted dataset health rows, primary-tinted `Refresh now` / `Check refresh status` with icon and compact status chip, real secondary management buttons (`Disable`, `Re-enable`, `Replace credentials`, muted-danger `Remove`), and elevated 2-column `Add a connection` form.
5. **Settings & Desktop Integration (`SettingsScreen.tsx`, `DesktopIntegration.tsx`)**: Balanced single-column macOS System Settings stack (`max-width: 48rem`) with aligned label/control rows, inline save bar with saved pill, unified `DesktopIntegration` card with semantic capability dots, and subtle `Prototype limits` footer card.
