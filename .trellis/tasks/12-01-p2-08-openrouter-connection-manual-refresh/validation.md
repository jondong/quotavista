# P2-08 Verification

Candidate verification is synthetic/mock-only. No live service, credential, account data, or production profile was used.

## Exact-SHA QA remediation

Independent QA of original candidate `29d07762194dcdd8b0793f2aa1a272c54228729a` returned **CHANGES REQUIRED**. This follow-up fixes only the four confirmed renderer gaps: typed permission/credential next actions, bounded foreground operation observation with retained nonterminal guard and recoverable cooldown admission, unmount/row-removal invalidation, and OpenRouter active-only action eligibility. P2-07 and backend semantics remain unchanged.

## Automated evidence

- `cd apps/desktop && npm test -- --run src/screens/ConnectionsScreen.test.tsx` — PASS, 23 tests.
- `cd apps/desktop && npm run typecheck` — PASS.
- `cd apps/desktop && npm run lint` — PASS, no issues.
- `cd apps/desktop && npm run i18n:check` — PASS, 238 keys with matching placeholders.
- `cd apps/desktop && npm test` — PASS, 8 files / 92 tests.
- `cd apps/desktop && npm run build` — PASS, Vite production renderer build.
- `cargo check -p quotavista-desktop` — PASS, 0 errors / 32 pre-existing ts-rs attribute warnings.
- `cd apps/desktop && npm run tauri -- build --debug --no-bundle` — PASS; native macOS debug app built with repository synthetic/mock-only inputs. Build success is not interactive UI observation.

## Focused renderer evidence

The Connections renderer tests exercise:

- exactly one selected OpenRouter connection ID;
- no manual refresh action on Kimi;
- same-tick duplicate activation suppression while IPC admission is unresolved;
- pending cooldown feedback without a success claim;
- running operation polling through existing `get_operation` to terminal success;
- typed IPC failure followed by successful retry;
- prior health, revision, and last-success timestamp remaining visible after failure.
The remediation regressions additionally cover active-only eligibility across every non-active lifecycle, typed permission guidance, a known nonterminal operation exceeding its four-observation foreground budget, duplicate suppression while that operation remains unresolved, deferred admission followed by unmount, and a deferred poll followed by row removal.


## Evidence separation

Renderer unit tests and the Vite build are automated/static evidence, not native observation. The native build uses only repository synthetic fixtures and does not prove live OpenRouter reconciliation. P2-07 remains open and resumes only after separately dispatched exact-SHA QA passes.

## Known gaps and deferred work

- No live Management Key or provider request was used; numeric console reconciliation remains P2-07 work.
- Independent exact-SHA QA is not performed by this worker.
- Kimi, history, alerts, auth rotation, release work, and backend semantics remain unchanged.
