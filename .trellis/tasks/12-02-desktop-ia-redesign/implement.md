# Implementation and validation

1. Preserve the screen identifiers, frontend state ownership, generated IPC and revision/operation guards. Put shell navigation and in-page action focus in App. Recompose Overview using types/formatters; keep non-primary metrics reachable without mixing scopes.
2. Recompose Activity, Connections and Settings within shared page header, surface, controls and state patterns. Retain all existing localized inputs and actions. Add bilingual keys and test operationally important transitions.
3. Run full frontend tests, lint, typecheck, catalog parity and build. Compare against exact frozen SHA for backend changes and run an offline macOS debug Tauri build with no bundle. Exercise representative states and transitions with isolated, synthetic browser fixtures; record viewports, exact commands, limitations and safe operator steps.

## Scope and dependency evidence

Base: 972b68e18dbafd7bcc39638d92824265d4ac7397, descended from main 7a754261185d16537ab44a9dfcc1acc95c0d17ee. The required P2-08 behavior is present at this exact coordinator-approved code-review candidate, not merged or marked archived; P2-07 is not a dependency. Do not start or change either task. The earlier UI-01/02/03 and polish children are historical; this is a distinct IA follow-up. Actual dispatch: traex / GPT-6.2-Sol (provider and model confirmed from runtime environment; high requested in the dispatch).
