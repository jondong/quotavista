# Validation record

Date: 2026-12-01

## Status

**Preparation complete; operator-led live acceptance remains open.** Provider authorization and live OpenRouter reconciliation were **NOT RUN**. This record does not pass A01, A04, or G02, and neither this child nor the Phase 2 parent may be completed from this evidence.

## Environment and baseline

- Host: macOS 27.2.1 (26B131), Darwin arm64.
- Frozen product: `7a754261185d16537ab44a9dfcc1acc95c0d17ee`.
- Product branch during preflight: `jondong/p2-07-openrouter-desktop-2`; product files matched the frozen SHA.
- Node 24.21.0, npm 12.2.3, rustc 1.99.1.
- Requested route: `google/gemini-3.1-pro-preview`, medium. It was unavailable to this worker; the session reported `traex/GPT-5.6-Sol`, so route compliance is **NOT MET** and is an actionable coordination blocker.
- Dependency: archived P2-06 `11-11-p2-06-live-evidence-docs`, status `completed`.
- Scratch root: `/tmp/quotavista-prototype`; it was absent before the run and removed afterward. Credential routing was forced to the in-memory session store with `QUOTAVISTA_SECRET_STORE=session-only`; no native credential store was opened by the app composition.

## Commands and results

| Command | Result |
|---|---|
| `git rev-parse HEAD` | PASS — exact frozen SHA. |
| `cargo test -p quotavista-desktop --lib connections --locked` | PASS — 20 passed, 65 filtered out. |
| `cd apps/desktop && npm test -- ConnectionsScreen` before dependency install | FAIL — `vitest: command not found`; recorded rather than hidden. |
| `cd apps/desktop && npm ci --ignore-scripts` | PASS — lockfile dependencies installed; npm reported 8 audit findings (7 moderate, 1 critical), outside this docs-only task. |
| `cd apps/desktop && npm test -- ConnectionsScreen` | PASS — 13 tests passed. |
| `cd apps/desktop && QUOTAVISTA_SECRET_STORE=session-only QUOTAVISTA_TRAY=off npm run tauri dev -- --no-watch` | PASS for native build/launch — dev build finished and launched `target/debug/quotavista-desktop`; stderr reported tray unavailable and notifications unconfirmed. The 600-second wrapper later timed out because a GUI event loop is intentionally long-running, so the wrapper terminal state is FAIL even though native launch was observed. |
| `orca computer wait --app quotavista-desktop --window-title "QuotaVista (Prototype)" ...` | PASS — actual Tauri window observed, PID 72574, 960×640. |
| `lsof -nP -a -p 72574 -iTCP -sTCP:ESTABLISHED` | PASS — no established TCP connections while the native observations were made. |
| `kill 72574; rm -rf /tmp/quotavista-prototype` | PASS — bounded process stopped and scratch state removed. |
| `git diff --check` | PASS. |

Build/run log: `.pi/tasks/01a23186-915d-745a-8b05-84aa34124d0a-51234/b2ab14b05.output` (local, not committed). Computer-use produced temporary screenshots under `/var/folders/.../T/orca-computer-use/`; they contain synthetic UI only and are not committed or offered as live evidence.

## Native Tauri observations

These are observations from the actual Tauri window, not Vite/browser substitution:

- The window title was **QuotaVista (Prototype)** and the banner said the prototype uses synthetic data only and no real provider accounts are connected.
- Connections showed seeded synthetic Kimi and OpenRouter rows in **Needs credentials** state. Each explained that session-only credentials must be provided again after restart.
- The **Add a connection** form exposed Provider, Connection alias, Credential kind, a password-style credential field, Storage, and Add connection.
- Credential kind showed **API key** and source/static evidence confirms the available choices are API key, Management key, and Session token.
- Storage showed **Device credential store (persists)** and source/static evidence confirms the second choice is **Session only (cleared on restart)**. The native run itself was forced to the session-only backend regardless of the add-form default.
- Row actions visible were Disable, Re-enable, Replace credentials, and Remove. Operation-status rendering exists for refresh operations.
- **Manual refresh control blocker:** no manual refresh control was present in the Connections native accessibility tree, and static search found `ipc.refreshConnections` implemented but no UI call site. Therefore manual refresh control/status acceptance is **FAIL/BLOCKED**, not silently passed.
- No-credential state is **PASS** for native observability: it was explicit and did not invent a balance.
- Synthetic failure/prior-value behavior was **NOT RUN in the GUI**. Triggering a provider attempt was unnecessary and unsafe; no credential was supplied. Static evidence says statistics retains the last successful view after read failure and the refresh path replaces values only on success, but that does not substitute for the required native/live failure-recovery observation.

## Static and automated evidence boundaries

The frozen source confirms secrets are cleared after every submission and never written to browser storage; credential storage choice is explicit. Existing frontend and Rust connection tests passed. These checks support the form/state observations but do not reconcile any account, prove provider precision, or prove live failure recovery.

## Actionable blockers

1. The assigned Gemini route was unavailable; coordinator should decide whether this run is acceptable or must be repeated on the requested route.
2. The native Connections window exposes no manual refresh control even though IPC supports refresh. Operator steps requiring repeated manual refresh cannot be completed as specified on this frozen candidate without a product change in a separate task.
3. Native failure/recovery with a last successful real value necessarily requires operator authorization and a real account; it remains NOT RUN here.

## Shortest safe operator checklist (future run only)

1. Use this same frozen candidate only after the manual-refresh blocker is resolved or explicitly waived. On the operator's own machine, start with session-only credential storage and a clean test profile.
2. In the official OpenRouter console, create a **Management Key** with the shortest feasible life. It is an administrative credential, not a vendor read-only key. Enter it only in the local app; never put it in chat, logs, screenshots, shell history, fixtures, commits, or task artifacts.
3. Add OpenRouter with credential kind **Management Key** and prefer **Session only**. Stop on any permission error; do not substitute an inference-key budget for account Credits.
4. At nearly the same instant, refresh the app and read the official console for the **same account**. Compare the app's displayed account balance and any surfaced total/usage with console Credits/total/usage. Record currencies/units, decimal precision, both retrieval times, and any discrepancy or reporting delay.
5. Confirm **account Credits** is visually distinct from **key budget**. Key budget is unsupported in this adapter and must not appear as an invented numeric account balance.
6. Repeat refresh after a short interval. Then cause only a safe, reversible refresh failure (for example, temporarily disconnect networking after a successful value is present). Confirm failure is clearly shown and the last successful value remains; restore networking and confirm a subsequent refresh recovers.
7. Remove the connection, ensure any session data is gone, and revoke the Management Key immediately. If durable storage was used despite the preference, remove the connection and credential reference before revocation.
8. Share only redacted evidence: result, timestamps/timing, precision, and discrepancy category/value if not sensitive. Never share the key, account/organization identifiers, raw provider payloads, or raw amounts when sensitive.

Kimi, Activity/Analytics, history, alerts, release acceptance, and same-account real credential rotation remain outside this run.
