# Desktop monitoring information architecture and UI

## Goal

A local candidate the owner can try: what can I still use, can I trust it, and what should I do now?

## Acceptance

- Overview leads with account balance and membership quota, provider, last successful reading and state, then actionable exceptions. An empty view routes to real setup. Failures retain last-good values, and missing is never shown as zero.
- Activity owns range filters, coverage, history and empty results. Connections owns row refresh/follow-up, credential lifecycle and feedback. Settings owns existing preferences. The four views share one accessible bilingual desktop shell.
- At 960 × 640, basic information and actions fit without page-wide horizontal scrolling. Check a narrower and wider view; preserve keyboard operation and existing theme behavior.
- Use only existing provider/IPC capability and synthetic test data. No backend, auth, release, or live-provider changes. Report exact commit, test evidence, and a safe local entry.
