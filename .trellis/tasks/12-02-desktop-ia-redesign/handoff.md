# Desktop preview handoff

## What changed

The shell now has four destinations with distinct jobs: Overview for current capacity and next actions, Activity for local history and coverage, Connections for provider health and management, and Settings for preferences and desktop behavior. The reading view no longer leads with backend revisions or uses spend as a balance. OpenRouter account credits and Kimi shared membership quota stay separate, with precision, provenance, timestamps, and explicit unavailable/stale states. The earlier OpenRouter refresh admission, polling and same-operation guards stay in the existing Connections flow.

The frozen base is `972b68e18dbafd7bcc39638d92824265d4ac7397`; its main ancestor is `7a754261185d16537ab44a9dfcc1acc95c0d17ee`. This is an unmerged frontend candidate. No provider client, backend, auth, generated contract, or dependencies changed. Dispatch ran on `traex/GPT-6.2-Sol` (runtime route confirmed; requested thinking level: high).

The follow-up after independent QA is limited to the labels inside Overview’s **Data details**. A per-key remaining amount uses the existing **Key budget** label, not **Account balance**; recorded tokens use the existing translated **Recorded tokens in range** label. Capacity selection, stale/unavailable rendering, and refresh behavior are unchanged.

## Try this preview locally

From the locked Mac handoff, browser QA used only an in-process mock IPC bridge, a fresh Chromium profile and a loopback Vite server. Browser fixtures can show an example OpenRouter balance; **the native synthetic OpenRouter demo does not produce an account balance at this base**, so the native card should say it is not available. Never enter real credentials or open an existing profile for testing. Neither artifact validates live provider reconciliation, Kimi live authorization, history backfill, alert delivery, or a platform release.

Run the isolated launcher after the Mac is unlocked; it uses a temporary home/data root, session-only credentials, no tray, a unique preview identifier and a sandbox blocking outbound IP:

```sh
/bin/sh /tmp/qv-grouper-ia-labels-r2.5BbaUU/launch-isolated-r2.sh
```

Preview executable (Apple Silicon, unbundled debug):

```text
/Users/jondong/projects/quotavista/.orca/workspaces/quotavista/grouper/target/debug/quotavista-desktop-ia-preview-r2
```

1. Overview: look for the synthetic marker, Kimi shared membership quota, and explicit OpenRouter account balance unavailability; compare the last-reading timestamp and the attention list. Follow **Manage connections**.
2. Connections: review seeded providers and their dataset timestamps. Try **Refresh now** on the synthetic OpenRouter row; **Check refresh status** appears only when an admitted operation needs follow-up. Credential setup is not necessary for the native walk-through; use only seeded rows. The browser fixture separately verifies a session-only add and clearing the synthetic input.
3. Activity: choose another range and a grain, then try a date with no records. Gaps and missing history are not zero. A failed query does not relabel earlier results as the newly selected range.
4. Settings: change the interface to Simplified Chinese, then back. Change or save a preference if desired; the launch profile is temporary. Reporting zone/currency and thresholds are stored preferences, not proof of currency conversion, reporting-zone integration, or an alert engine. Quit or close the preview when finished.

## Verification results

- The R2 handoff with the exact candidate commit, binary fingerprint, and verification results is at `/tmp/qv-grouper-ia-labels-r2.5BbaUU/HANDOFF.md`. The two synthetic browser rechecks and screenshots in the same directory cover the original defects in English and Simplified Chinese.
- Earlier Chromium verification on the parent candidate covered all four screens at 760 × 520, 960 × 640, and 1360 × 900, including degraded states, last-good retention, keyboard focus, session-only setup, and same-ID refresh follow-up. The R2 browser recheck targets Overview Data details only.
- macOS startup preflight is not native visual or interaction approval. Use only seeded demo rows; independent exact-SHA QA and the native click-through are separate from this handoff.
## Reproduce

```sh
cd apps/desktop
npm ci --offline --no-audit --no-fund
npm test -- --reporter=dot
npm run lint
npm run typecheck
npm run i18n:check
npm run build
CARGO_NET_OFFLINE=true npm run tauri -- build --debug --no-bundle --config '{"identifier":"com.quotavista.iapreviewgrouperr2"}'
cp ../../target/debug/quotavista-desktop ../../target/debug/quotavista-desktop-ia-preview-r2
codesign -v ../../target/debug/quotavista-desktop-ia-preview-r2
```

Browser screenshots and the isolated fixture driver are in `/tmp/qv-grouper-redesign.klFDsr/`: `overview-degraded-960x640.png`, `overview-empty-760x520.png`, `activity-partial-960x640.png`, `connections-960x640.png`, `settings-zh-960x640.png`, and `overview-synthetic-dark-1360x900.png`. They are Chromium screenshots, not native evidence. The fixture driver is `browser-qa.mjs` and expects this worktree's Vite frontend at `127.0.0.1:18426`; use `npm run dev -- --host 127.0.0.1 --port 18426 --strictPort` and stop the server after testing. No server is needed for the native build.
