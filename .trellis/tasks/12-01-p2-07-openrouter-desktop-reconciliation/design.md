# Design

## Safety boundary

Run the frozen desktop composition on macOS with `QUOTAVISTA_SECRET_STORE=session-only`. The current product root is the fixed system temporary directory `quotavista-prototype`, so the preflight must first prove that a clean scratch root can be used without touching an owner's state. If that cannot be proved without a product change, native interaction is blocked and must remain NOT RUN. No browser/Vite preview counts as native evidence.

Provider access remains disabled by supplying no credential and by monitoring the process for external provider connections during the bounded run. Do not inspect environment variables, Keychain, browser storage, shell history, or existing databases for secrets.

## Evidence classes

1. Baseline: exact git SHA, branch, host, toolchain, and route actually available.
2. Static/automated: product source and non-secret tests that explain controls and expected states.
3. Native GUI: only observations from the actual Tauri window in an isolated scratch state.
4. Live acceptance: operator-only, explicitly NOT RUN here.

## Result policy

Record actual outcomes and blockers. Do not repair product code. Leave this child and parent open, and do not convert A01, A04, or G02 from Pending.
