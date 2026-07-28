# Testing

## Current state (as ported)
- **`apps/mobile`** has a Jest setup (`jest.config.js`, `__tests__/`, `react-test-renderer`) and a
  `test` script, but only the **default RN scaffold test** (`__tests__/App.test.tsx`) exists —
  effectively no real coverage (verified 2026-07-01). **That one test currently fails** (verified
  2026-07-29) — see `docs/known-issues.md` #13. `jest.config.js` is a bare
  `preset: 'react-native'` with no `setupFiles`, so the native modules `App.tsx` pulls in are
  unmocked and the render throws before reaching any app code.
- **`apps/backend`** has no test script (only `check` = `tsc --noEmit`) and **no test files**.
- **`apps/admin`** has lint but no test script or tests.
- **`apps/web`** has `astro check` (type/diagnostics) but no unit tests.

## Strategy (target)
- **Type safety as the baseline gate:** every app must pass its `check`/typecheck before merge.
  Run via `npm run check` at the root (Turbo fans out; mobile checked separately).
- **Backend:** prioritize service-layer unit tests and route integration tests (auth, challenge
  lifecycle, payments). No framework is wired yet — adding one is a Workflow 1 task; document the
  choice in an ADR.
- **Mobile:** extend the existing Jest setup for components/services.
- **Admin/web:** lint + typecheck are the current bar; add component tests as features warrant.

## Running
| App | Command |
|---|---|
| All workspace apps (typecheck) | `npm run check` |
| All workspace apps (lint) | `npm run lint` |
| Mobile tests | `npm --prefix apps/mobile test` |

## Rules
- Write tests only for documented behavior (see `CLAUDE.md`).
- If tests fail, fix the code — do not weaken the test.
- Record any new test tooling decision as an ADR in `docs/decisions/`.

[UNKNOWN — needs verification] Coverage thresholds and CI enforcement are not defined in the ported
code. Confirm with the operator.
