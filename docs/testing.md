# Testing

## Current state (verified 2026-08-05)

**The repo has zero test files.** Type checking and linting are the only automated gates — and as of
2026-08-05 they cover **every** app: root `npm run check` handles backend/web/admin, and
`mobile.yml`'s `validate` job runs `tsc --noEmit` for mobile, which sits outside the Turbo fan-out.
No app carries a tolerated error baseline any more, so any type error in CI is new.

- **`apps/mobile`** keeps its Jest harness (`jest.config.js`, `react-test-renderer`) and a `test`
  script — now `jest --passWithNoTests`, so it exits 0 with no tests and needs no change once real
  ones land. The former `__tests__/App.test.tsx` was **deleted 2026-08-05**: it was the untouched RN
  scaffold test (13 lines, **zero assertions**, rendered `<App/>` and asserted nothing) and had
  **never passed in this repo's history**, because `App.tsx` pulls in native modules that throw under
  Jest with no `setupFiles` to mock them. Keeping it would have meant mocking six-plus native modules
  in perpetuity to assert only that the import graph does not throw. It was also blocking every
  `backend-stage` deploy — a red mobile check on `main`'s HEAD stopped Heroku's gated auto-deploy.
  That coupling is now closed structurally (`mobile.yml` is scoped to `branches: [dev, main]`); see
  `docs/deployment.md`.
- **`apps/backend`** has no test script (only `check` = `tsc --noEmit`) and **no test files**.
- **`apps/admin`** has lint but no test script or tests.
- **`apps/web`** has `astro check` (type/diagnostics) but no unit tests.

> **Where coverage should start:** the backend service layer — payments, auth, and point calculation
> carry the most behaviour and the most risk, and none of it is covered. That is a Workflow 1 task
> (pick a framework, record it as an ADR). Restoring a mobile whole-`App` smoke test is **not** the
> priority; it was deliberately declined as a weak signal with a high maintenance cost.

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
| Mobile tests | `npm --prefix apps/mobile test` (currently a no-op — no test files) |

## Rules
- Write tests only for documented behavior (see `CLAUDE.md`).
- If tests fail, fix the code — do not weaken the test.
- Record any new test tooling decision as an ADR in `docs/decisions/`.

[UNKNOWN — needs verification] Coverage thresholds and CI enforcement are not defined in the ported
code. Confirm with the operator.
