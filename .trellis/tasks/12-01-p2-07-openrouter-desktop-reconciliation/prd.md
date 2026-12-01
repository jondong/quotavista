# P2-07 OpenRouter desktop balance reconciliation

## Goal

Prepare and preflight the frozen native macOS desktop candidate for an operator-led OpenRouter account-balance reconciliation without using credentials or contacting providers. Keep the live acceptance open for the operator.

## Dependency and baseline

- Depends on archived P2-06: `11-11-p2-06-live-evidence-docs` (`completed`).
- Frozen product baseline: `7a754261185d16537ab44a9dfcc1acc95c0d17ee` on `main`; product preflight must use this tree.
- This child may change only its Trellis artifacts and the parent linkage created by Trellis.

## Requirements

- Launch the actual Tauri desktop window on macOS in scratch state, with session-only credential storage and no real credentials.
- Observe the OpenRouter connection form, credential choices, manual refresh controls/status, and no-credential behavior. Observe synthetic failure/prior-value behavior only when provider access is disabled or demonstrably not contacted.
- Do not read or use real keys, credential stores, live app profiles, provider payloads, account identifiers, or production state. Do not contact OpenRouter or Kimi.
- Separate native GUI observations from static or automated evidence. If native isolation is impossible, record the exact blocker; never substitute a browser preview.
- Give the operator a short safe checklist for same-account console reconciliation, precision/timing, repeated refresh, and failure/recovery.
- State that a Management Key is an administrative credential, use the shortest feasible life, enter it only on the operator's machine, prefer session-only storage, remove the connection and revoke the key after the run, and share only redacted evidence.
- Exclude Kimi, Activity/Analytics, history, alerts, release, and same-account credential rotation.

## Acceptance criteria

- [x] The frozen product SHA and completed P2-06 dependency are verified before preflight.
- [x] Native macOS Tauri preflight evidence is recorded with exact commands and pass/fail/not-run results.
- [x] The safe operator checklist covers displayed account balance and surfaced total/usage against the official console, currency/decimal precision, retrieval times, account Credits versus unsupported key budget, repeated refresh, and safe failure/recovery where the last successful value remains and failure is clear.
- [x] Credential handling and redaction constraints are explicit.
- [x] Provider authorization and live reconciliation are recorded as **NOT RUN**; A01, A04, and G02 remain Pending and this task remains open.

## Out of scope

Product-code or build-configuration changes; real credentials or provider calls; Kimi; Activity/Analytics; history; alerts; release work; same-account real rotation; push, PR, merge, automation, or archive.
