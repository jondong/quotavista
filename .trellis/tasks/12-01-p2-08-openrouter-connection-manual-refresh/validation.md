# P2-08 Verification

Candidate verification is synthetic/mock-only. No live service, credential, account data, or production profile was used.

## Exact-SHA QA remediation

Independent QA of original candidate `29d07762194dcdd8b0793f2aa1a272c54228729a` returned **CHANGES REQUIRED**. This follow-up fixes only the four confirmed renderer gaps: typed permission/credential next actions, bounded foreground operation observation with retained nonterminal guard and recoverable cooldown admission, unmount/row-removal invalidation, and OpenRouter active-only action eligibility. P2-07 and backend semantics remain unchanged.

Independent QA round 2 of `35584a2c3670e67ad4f5ceff484eb2e3f5e4834e` also returned **CHANGES REQUIRED**. The third candidate replaces the cap-only guard with uniquely owned per-row attempts: four delayed foreground observations, one exact-operation user recheck, one bounded reconciliation per deduplicated change event, and ownership validation after every await. Removal and unmount cancel timers and invalidate attempts; StrictMode setup restores mounted ownership. A retained operation is never a new admission, and cooldown/terminal results release the action.
Independent QA round 3 of `3b32eb71ea5b2185bc8983f121f1cacf50d9fc26` found one blocker: an error during the first observation was treated as admission failure. This candidate distinguishes those phases. Once the accepted operation is known, a typed observation error preserves its exact ID and releases only observer busy state, so Check refresh status continues that operation; only a true pre-admission error deletes the attempt.

## Automated evidence

- `cd apps/desktop && npm test -- --run src/screens/ConnectionsScreen.test.tsx` — PASS, 27 tests.
- `cd apps/desktop && npm run typecheck` — PASS.
- `cd apps/desktop && npm run lint` — PASS, no issues.
- `cd apps/desktop && npm run i18n:check` — PASS, 239 keys with matching placeholders.
- `cd apps/desktop && npm test` — PASS, 8 files / 96 tests.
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
Round-2 regressions additionally cover terminal-after-cap recovery through both explicit single-row status check and a deduplicated change event, no duplicate admission, stale deferred admission suppression across row removal/restoration and a newer attempt, and running-to-terminal behavior under React StrictMode replay.
The round-3 regression covers running admission with `op-original`, a typed `storage_error` from its first `get_operation`, retained Check refresh status, and terminal success from a second `get_operation` of that same ID with exactly one `refresh_connections` admission.


## Evidence separation

Renderer unit tests and the Vite build are automated/static evidence, not native observation. The native build uses only repository synthetic fixtures and does not prove live OpenRouter reconciliation. P2-07 remains open and resumes only after separately dispatched exact-SHA QA passes.

## Known gaps and deferred work

- No live Management Key or provider request was used; numeric console reconciliation remains P2-07 work.
- Independent exact-SHA QA is not performed by this worker.
- Kimi, history, alerts, auth rotation, release work, and backend semantics remain unchanged.
