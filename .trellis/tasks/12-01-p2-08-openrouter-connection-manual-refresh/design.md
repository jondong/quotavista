# P2-08 Design

## Change boundary

The behavior gap is on the Connections screen: existing backend/IPC refresh wiring accepts selected connection IDs and reports typed admission/operation state, but no row-level UI invokes it. The smallest change belongs in the Connections renderer and its existing IPC/change-event state flow.

Expected product changes are limited to the Connections screen/component, its focused renderer tests, and en/zh-CN catalog entries. Trellis artifacts document the bounded task. No backend contract, provider, scheduler, transport, persistence, or unrelated screen changes are planned.

## Interaction

An eligible OpenRouter row receives a localized **Refresh now** button. Activating it places that row in a local submission guard before awaiting IPC, invokes `refreshConnections([connection.id])`, and renders an accessible row status. The guard is independent per connection so one row cannot duplicate its own admission request.

The UI distinguishes a submitted/pending request from completed refresh data. It maps typed admission or error outcomes to localized queued, merged, blocked/cooldown, credential-unavailable, success, or failure messages. Existing connection health/freshness and last-success display remain the authority for data state and are not cleared on error.

The existing operation/revision/change-event path remains responsible for subsequent snapshots and terminal state. If inspection shows the renderer cannot correlate or observe terminal outcomes through that path, implementation stops rather than inventing state or widening backend scope.

## Accessibility and localization

Use the project’s existing button, disabled/busy, status/live-region, and catalog patterns. Status text must stand alone without color. Add exact parity entries to English and Simplified Chinese catalogs.

## Verification

Renderer tests assert one selected ID, absence on Kimi/non-eligible rows, duplicate suppression while the promise is unresolved, typed failure then recovery/success, terminal status where observable, and preservation of prior last-success text/timestamp after an error. Full frontend checks and a mock/synthetic-only native smoke are recorded separately.
