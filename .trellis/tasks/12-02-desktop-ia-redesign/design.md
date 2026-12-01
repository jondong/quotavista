# Design: one workspace, four jobs

- Overview is the decision screen: show separately scoped OpenRouter account balance and Kimi membership quota as applicable, followed by an attention list ordered by credential/permission issues, failures or exhausted capacity, stale readings, pending states, then unavailable data. Read metric truth and timestamps from the existing DTOs. Use explicit last-known and unavailable copy; no invented zero, percentage, reset, or cross-account sum. Move range/usage context to Activity and revision metadata out of the reading path.
- Activity (existing Statistics screen and contracts) answers what was recorded: a compact range/granularity bar above coverage, range summary, lanes and plan breakdown. Empty and partial history differ; when a query fails, keep the prior result tied to its own range.
- Connections takes the actions: provider and account identity, lifecycle and dataset health, inline refresh and same-operation follow-up, then a quiet management group and a separately anchored connect form. Preserve the existing IPC, credential lifecycle and operation state machine.
- Settings groups appearance/language, reporting, refresh, and stored thresholds. Save feedback remains local and threshold or platform limitations remain explicit. A shared light-first shell uses existing dark-mode and focus tokens. At narrow sizes collapse the navigation rail to a compact bar; tables alone may scroll.

## Now vs later

Now: existing local/synthetic demonstrations, offline history visible with provider coverage differences, OpenRouter account-credit presentation and manual refresh when the frozen base makes it eligible, and stored preferences. No key budget promoted to account balance. Not here: supported Kimi live authorization, history backfill, alert-engine delivery, migrations, provider/network changes, or platform release. Browser fixture evidence is not native or provider evidence.
