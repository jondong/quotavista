# Implementation Plan: Desktop UI Visual & Craft Polish (Round 3)

- Base commit: `cf1839c185dcc30698a4aa8d4c3483fa31a72a7d`
- Branch: `jondong/ui-polish-r3`

## Files Planned for Modification

- `apps/desktop/src/styles.css` — 3-tier light/dark tokens, custom form controls, focus-ring fix, sidebar rail, screen polish, responsive rules.
- `apps/desktop/src/App.tsx` — Full-height sidebar rail replacing redundant top header, compact brand lockup, bottom-pinned language selector + synthetic status card.
- `apps/desktop/src/i18n/en.json`, `apps/desktop/src/i18n/zh-CN.json` — Capitalize `common.freshness.stale` (`"Stale"`), add any concise UI labels needed with strict bilingual parity.
- `apps/desktop/src/screens/OverviewScreen.tsx` — Capacity card polish, safe ratio progress bar, all-clear/severity attention rows, styled `Data details` disclosure.
- `apps/desktop/src/screens/StatisticsScreen.tsx` — Compact toolbar, separated provisional badge, rounded coverage callout, rebuilt SVG `LaneChart` with gridlines/rounded bars/hover readout, modern plan breakdown table.
- `apps/desktop/src/screens/ConnectionsScreen.tsx` — Compact cards with inline alias+rename, dotted dataset health rows, refined action buttons while preserving exact refresh state machine.
- `apps/desktop/src/screens/SettingsScreen.tsx`, `apps/desktop/src/components/DesktopIntegration.tsx` — Single-column macOS System Settings grouped stack and unified desktop integration card.
- Focused tests in `apps/desktop/src/App.test.tsx`, `OverviewScreen.test.tsx`, `StatisticsScreen.test.tsx`.

## Verification Gates

1. `npm test -- --reporter=dot`
2. `npm run lint`
3. `npm run typecheck`
4. `npm run i18n:check`
5. `npm run build`
6. Zero non-frontend/non-trellis diff vs `cf1839c185dcc30698a4aa8d4c3483fa31a72a7d`
7. Fresh synthetic Chromium screenshots across all screens, light & dark, `en` & `zh-CN`, at `960x640`, `760x520`, and `1360x900`
8. Offline macOS debug Tauri preview binary + `codesign -v` + SHA-256 + safe isolated launcher script + `HANDOFF.md`
