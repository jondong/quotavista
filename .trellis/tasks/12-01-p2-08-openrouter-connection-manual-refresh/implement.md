# P2-08 Implementation plan

1. Inspect the Connections renderer, generated IPC types, operation/revision/change-event subscription, catalogs, fixtures, and adjacent tests. Confirm the existing contract can expose honest admission and terminal status without backend changes.
2. Add the smallest OpenRouter-only per-row action and an independent per-connection in-flight guard. Pass a one-element selected-ID array to existing `ipc.refreshConnections`.
3. Map existing typed admission, operation, and error states to localized accessible feedback. Preserve health, freshness, and last-success data on errors.
4. Add focused renderer tests for selected-ID targeting, non-eligible/Kimi exclusion, duplicate suppression, lifecycle status, failure/recovery, and last-success preservation.
5. Run focused tests, full frontend tests, lint, typecheck, i18n parity, and build. Run an isolated native macOS mock/synthetic smoke if feasible and label native observations separately from browser/static/test evidence.
6. Record verification evidence and known gaps, commit locally, and report the exact candidate SHA for independent exact-SHA QA. P2-07 resumes only after that separate QA passes; do not close or alter P2-07 here.

## Stop conditions

Stop with evidence and the smallest proposed scope change if terminal status cannot be observed through the existing frontend/IPC contract, if the base differs from `16db03a1fad2f2393d643ab48ed48544b1befbcc`, or if an equivalent implementation is already underway.
