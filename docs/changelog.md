# Changelog

One entry per session that touches code or documents. Newest first.

## 2026-06-27 — Doc-sync pass (drift fixes) + CLAUDE.md workflow/standards update

**Workflow:** 3 (Refactoring — document sync). **Author:** Claude.

### CLAUDE.md
- Removed **Workflow 4 — QA**; the framework is now **three workflows**. Updated Session Discipline
  and the `docs/features/*.md` Document Map row to match.
- Added **Code Quality Standards** (UI ≤300 / logic ≤200 line budgets with an irreducible-content
  override; no-duplication rule; comments: none inline, single-line only when unavoidable) and
  **Documentation Depth** (per-file imports/variables/functions/logic, emphasizing logic).

### Drift fixed (docs synced to code; verified against source)
- `modules/backend.md`: corrected the **jobs** list — five modules (`pointCalculator`,
  `advanceToNextWeek`, `expireElapsedChallenges`, `moveFinishingChallenges`, `notification`) run
  daily via `startJobScheduler()` (cron `0 0 * * *`, `Australia/Sydney`); only three have
  `POST /api/test/*` triggers (was "each"). Fixed the `config/` row (Firebase admin service-account
  JSON, not env-loading).
- `architecture.md`: expanded the scheduled-jobs data-flow step to match the five jobs.
- `conventions.md`: corrected the backend **Env** note — `dotenv` in `index.ts`, template at
  `.env.example`, `src/config/` holds the Firebase service-account JSON.
- `testing.md`: removed the dangling **Workflow 4** reference.
- `known-issues.md`: #1 updated (root install done, workspace checks pass per changelog; mobile
  still pending). #6 added the backend Firebase **admin service-account key** — present in
  `src/config/` and **not gitignored**.
- `README.md`: env setup now points to `apps/backend/.env.example`; Status reflects installed +
  typechecked workspace apps (mobile still separate/unverified).

### Not changed (out of scope for a drift pass)
- Per-endpoint API contracts and per-column schema detail remain `[UNKNOWN]`; deeper per-file
  documentation to the new Documentation Depth standard was deferred.

## 2026-06-19 — Populate `packages/*` with real shared code (supersedes "apps-only")

**Workflow:** 3 (Refactoring). **Author:** Claude.

> Reverses the "apps-only / no packages" decision from the entry below. An *empty* `packages/`
> was the real problem; `packages/*` is reinstated and populated with working shared code.

### New packages (`packages/*`) — see `docs/modules/packages.md`
- **`@healthbingo/types`** — domain types, enums (`ChallengeStatus`, `Role`, …), and award
  constants. Seeded from the backend's former `src/interfaces/*` + `constants/awards.ts`. Built
  package (has runtime enums). Backend keeps **re-export shims** at the old `interfaces/` and
  `constants/awards.ts` paths, so its ~63 importers were untouched. The Express-coupled
  `AuthRequest` deliberately stayed in the backend. Consumed by all four apps.
- **`@healthbingo/tsconfig`** — `base`/`node`/`react` presets mirroring each app's prior options
  (behavior-neutral). Backend and admin now extend them.
- **`@healthbingo/eslint-config`** — `./node` (ESLint 8 legacy) for backend, `./react` (ESLint 9
  flat) for admin. Also fixed a latent bad extends ref (`@typescript-eslint/recommended` →
  `plugin:@typescript-eslint/recommended`).
- **`@healthbingo/utils`** — pure currency/number/percent + day/countdown helpers. Built package.
  Mobile's `date.utils.ts` now re-exports the pure helpers from it.

### Wiring
- Root `workspaces` re-adds `packages/*`. Added `@healthbingo/*` deps to backend/admin/web; mobile
  (workspace-excluded) uses `file:` deps; built packages have a `prepare` build so `file:` installs
  produce `dist`.
- Fixed `apps/web/tsconfig.json` to extend `astro/tsconfigs/strict` (package ref) instead of the
  hardcoded `./node_modules/...` path, which broke under workspace hoisting.

### Verification (ran `npm install` + checks)
- ✅ Backend `tsc --noEmit` passes (types shims + tsconfig preset resolve).
- ✅ Web `astro check`: 0 errors/0 warnings.
- ✅ Admin `tsc -b` passes; admin `eslint` (flat config from package) resolves and runs.
- ✅ Backend `eslint` (legacy config from package) resolves and runs.
- ℹ️ Backend lint (49) and admin lint (22) report **pre-existing** code-style debt (indent,
  no-explicit-any, prefer-const) — same rules as before; not introduced by this change. Tracked as
  app-level cleanup, out of scope for the monorepo refactor.
- ⚠️ Mobile not built/verified here (separate `npm run mobile:install` + RN toolchain required).

### Docs synced
- `CLAUDE.md`, `architecture.md`, `known-issues.md` (#2/#3), ADR `0001`, `modules/mobile.md`,
  `README.md`, and new `docs/modules/packages.md`.

## 2026-06-19 — Refactor: clean up monorepo structure (apps-only)

**Workflow:** 3 (Refactoring). **Author:** Claude.

### Structure
- **Removed the `packages/` layer entirely.** Project scope is apps-only; `packages/.gitkeep`
  deleted and `packages/*` dropped from the root `workspaces` array. ADR 0001 revised accordingly.

### Cruft removed across apps
- `.cursor/` (admin, backend, mobile) and per-app `.vscode/` (backend, mobile).
- `apps/mobile/android/app/.cxx/` — **447 MB** of leaked native build cache.
- `apps/web/.astro/` (generated cache) and `apps/mobile/android/.kotlin/` (build artifact).
- `.DS_Store` files; empty `apps/mobile/.../res/xml`.

### Mobile fixes
- Removed invalid `android/.../res/raw/` **subdirectories** (`Task Complete/`, `Just joined
  'Let's Go'/`, etc.). Android `res/raw` forbids subfolders and spaces in names; these accidental
  copies of `src/assets/sounds/` would break `aapt`. The valid flat lowercase files remain.
- Relocated `apps/mobile/scripts/setup-android-sounds.md` (a doc misplaced in a scripts folder)
  into `docs/modules/mobile.md` as a "Sound assets (Android)" section; removed the now-empty
  `apps/mobile/scripts/`.

### Backend
- Added `apps/backend/.env.example` (template derived from the real, gitignored `.env`). Resolves
  known-issue #1's env-template gap. The real `.env` stays local and gitignored.

### Hardening
- `.gitignore`: added `.cursor/`, `apps/mobile/android/app/.cxx/`, `apps/mobile/android/.kotlin/`.

### Kept (verified NOT cruft)
- `apps/mobile/.bundle/config` (RN template Ruby bundler config), `apps/mobile/.npmrc`
  (`legacy-peer-deps=true`), `apps/mobile/.watchmanconfig`, `apps/backend/.sequelizerc`,
  per-app `README.md`, font/asset placeholder READMEs, and web blog content `.md` files.

### Docs synced
- `CLAUDE.md`, `architecture.md`, `known-issues.md` (#2/#3 reframed as accepted; #5/#6 updated),
  ADR `0001`, `modules/mobile.md`.

---

## 2026-06-19 — Monorepo port from `bingo`

**Workflow:** New structure (monorepo migration). **Author:** Claude.

### What changed
- Ported the four `bingo` apps into a single npm-workspaces + Turborepo monorepo:
  - `bingo-backend-app`  → `apps/backend` (`@healthbingo/backend`)
  - `health-bingo-admin` → `apps/admin` (`@healthbingo/admin`)
  - `healthbingo-web`    → `apps/web` (`@healthbingo/web`)
  - `bingo-mobile-app`   → `apps/mobile` (`HealthBingo`, **workspace-excluded**)
- Code only was ported (no `node_modules`, `dist`/build artifacts, `.git`, `docs/`, or stale
  boilerplate markdown). Mobile native build dirs (`android/build`, `ios/Pods`, `.gradle`) excluded;
  native source (`android/`, `ios/`) kept.
- Added root config: `package.json` (workspaces + Turbo + `mobile:*` scripts), `turbo.json`,
  `.gitignore`, `.nvmrc` (Node 20.16.0), `packages/.gitkeep`.
- Scoped workspace package names to `@healthbingo/*` (mobile name unchanged).
- Initialized fresh git history (`main`). No commit made.
- Rewrote `CLAUDE.md` for this project (removed the inherited job-platform/`documents/JOB_SYSTEM.md`
  boilerplate; added monorepo orientation; kept the four-workflow framework).
- Authored a fresh `docs/` set from the ported code: `architecture.md`, `conventions.md`,
  `data-model.md`, `api.md`, `modules/{backend,admin,web,mobile}.md`, `testing.md`,
  `known-issues.md`, this changelog, and ADR `decisions/0001-monorepo-structure.md`. Added `README.md`.

### Not done / verified
- **Dependencies not installed and build not verified** — see `docs/known-issues.md` #1.
- New docs are thinner than the originals on per-endpoint/per-column detail; `[UNKNOWN]` markers
  flag what still needs verification (`api.md`, `data-model.md`).

### Decisions
- See ADR `docs/decisions/0001-monorepo-structure.md` (npm workspaces + Turbo, mobile excluded,
  fresh git, code-only port).
