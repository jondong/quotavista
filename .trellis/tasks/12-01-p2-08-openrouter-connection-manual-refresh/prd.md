# P2-08 OpenRouter connection manual refresh

## Goal

Add an operator-led, per-connection **Refresh now** action for OpenRouter rows on the Connections screen, with honest localized feedback from the existing refresh operation contract.

## Prerequisite and follow-on

- The completed code prerequisite is archived P2-04 (`10-29-p2-04-refresh-wiring`).
- P2-07 at base `16db03a1fad2f2393d643ab48ed48544b1befbcc` is enabling preflight evidence, not a completed dependency. Preserve its evidence unchanged.
- P2-07 resumes only after this candidate passes separately dispatched exact-SHA QA. This task does not close or duplicate P2-07.

## Requirements

- Expose the action only on eligible OpenRouter connection rows. Do not add a Kimi action and do not refresh every connection.
- Call existing `ipc.refreshConnections` with exactly the selected connection ID. Reuse its typed result/error and existing operation, revision, and change-event paths; add no transport, scheduler, provider, command, or dependency.
- Keep a separate per-row in-flight guard so repeated clicks cannot enqueue duplicate user requests.
- Represent admission and lifecycle honestly: pending, queued, merged, cooldown/blocked, unavailable credentials, success, and terminal failure must not be collapsed into “data refreshed.”
- Show localized, actionable failure or blocked status and successful completion only when known.
- Preserve existing last-success values and timestamps when refresh admission or execution fails; never fabricate or clear them.
- Follow existing localization and accessibility patterns in English and Simplified Chinese.
- Remain within the Connections frontend, adjacent tests/catalogs, and this child’s Trellis artifacts unless existing IPC cannot expose observable terminal status. If it cannot, stop with evidence and a minimal proposed scope change rather than altering backend semantics.

## Out of scope

Kimi experience, all-connections refresh, backend semantics, provider transport, scheduling, history, alerts, credential rotation, auth design, release work, and shell redesign are excluded. No live credentials, provider calls, identifying data, or production profiles may be used.

## Acceptance criteria

- [ ] Clicking **Refresh now** on an eligible OpenRouter row submits exactly that connection ID once.
- [ ] Non-eligible rows, including Kimi, have no new manual-refresh entry.
- [ ] Rapid repeated activation while a row request is in flight produces one user request.
- [ ] Pending/queued/merged/cooldown/credential-unavailable states and terminal success/failure are communicated without claiming admission equals refreshed data.
- [ ] A terminal failure is safe, actionable, recoverable on a later attempt, and leaves prior last-success information intact.
- [ ] Focused renderer tests cover selection, exclusion, duplicate guard, failure/recovery/terminal status, and last-success preservation.
- [ ] Frontend focused/full tests, lint, typecheck, i18n parity, and build pass; synthetic/mock-only native smoke is recorded separately if feasible.
- [ ] Candidate is committed locally and reported for separate exact-SHA QA; this task does not self-approve P2-07.

## Known blocked edge

Live reconciliation remains blocked without a locally supplied OpenRouter Management Key and separate exact-SHA QA. Neither is performed in this task.
