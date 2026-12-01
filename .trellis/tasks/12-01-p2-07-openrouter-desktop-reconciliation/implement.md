# Implementation plan

1. Verify HEAD equals the frozen SHA, P2-06 is completed, and only allowed Trellis paths change.
2. Inspect the frozen desktop composition and existing non-secret tests for its data-root, session-only store, OpenRouter form, refresh, and error-retention behavior.
3. Run the smallest relevant automated checks without credentials or provider access.
4. Attempt a bounded native Tauri launch only if the app database and credential store can be isolated from owner state; otherwise record the exact blocker and keep native observations NOT RUN.
5. Write `validation.md` with environment, route availability, exact commands/results, evidence paths, native versus static evidence, blockers, and the shortest safe operator checklist.
6. Recheck scope and leave the child and parent open for operator-led live acceptance.
