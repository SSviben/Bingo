# Changelog

One entry per session that touches code or documents. Newest first.

## 2026-06-30 — Fix: Metro cannot resolve `@healthbingo/domain` / `@healthbingo/utils`

**Workflow:** 2 (Bug fix — Metro/monorepo config). **Author:** Claude.

- Metro bundling failed with `Unable to resolve module @healthbingo/domain` (from
  `apps/mobile/src/constants/config.ts`). After the types→domain refactor, mobile began importing the
  built shared packages at runtime (`@healthbingo/domain` in `constants/config.ts` + `constants/awards.ts`,
  `@healthbingo/utils` in `utils/date.utils.ts`). They are symlinked into mobile's `node_modules` but
  their source lives in `packages/*`, outside Metro's default watch root, so Metro refused to bundle them.
- **Fix:** `apps/mobile/metro.config.js` now adds `packages/domain` and `packages/utils` to
  `watchFolders` and pins `resolver.nodeModulesPaths` to mobile's `node_modules`. Both packages are
  dependency-free with no nested `node_modules` (no Haste collision).
- Verified with `npx react-native bundle --platform android --reset-cache` → "Done writing bundle output".
  Note: a dev server already running on 8081 must be restarted with `--reset-cache` to pick up the change.
- Updated `docs/modules/mobile.md` (new "Metro config" section).

## 2026-06-30 — Fix: Android build fails on `react-native-iap` flavor ambiguity

**Workflow:** 2 (Bug fix — native build config). **Author:** Claude.

- `npm run mobile:android` failed at dependency resolution: Gradle could not choose between the
  `amazonDebugApiElements` and `playDebugApiElements` variants of `:react-native-iap` (v12.16.4),
  because the library declares a `store` flavor dimension (`amazon` / `play`) and the app module
  declares no flavors of its own.
- **Fix:** added `missingDimensionStrategy 'store', 'play'` to `defaultConfig` in
  `apps/mobile/android/app/build.gradle` (one line) — selects the Google Play variant for all build
  types. This is the library's documented requirement; `play` matches the existing
  `com.google.gms.google-services` setup.
- Verified with `./gradlew :app:assembleDebug` → `BUILD SUCCESSFUL` (an initial run hit a transient
  parallel CMake / `mergeExtDexDebug` MD5 error on Windows that cleared on rerun; unrelated to the fix).
- Updated `docs/modules/mobile.md` (Native config) to document the flavor-selection requirement.

## 2026-06-28 — Refactor: rename `@healthbingo/types` → `@healthbingo/domain` + consolidate domain constants

**Workflow:** 3 (Refactoring — naming + duplication removal + doc sync), with a Workflow-2 touch on
the payments constants. **Author:** Claude.

- **Renamed** the shared package `@healthbingo/types` → `@healthbingo/domain` (folder
  `packages/types` → `packages/domain` via `git mv`; package `name` + description updated). Rationale:
  the package ships runtime enums and `const` maps, so it is a domain-model package, not a type-only
  one — the old name misrepresented it. See ADR `docs/decisions/0002-rename-types-to-domain.md`.
- Updated every consumer of the old name: `apps/{admin,web,backend}/package.json` (`"*"` deps),
  `apps/mobile/package.json` (`file:../../packages/domain`), backend `src/interfaces/index.ts` and
  `src/constants/awards.ts`. Ran root `npm install` + `npm run mobile:install` to relink (each:
  "added 1 package, removed 1").
- **Consolidated shared domain constants** into the package (they were the gap left when only the
  award constants had been consolidated):
  - New `packages/domain/src/plan.ts` — `PaymentPlans` + `PaymentPlan` interface, and the canonical
    Apple IAP product-ID defaults (`APPLE_PRODUCT_IDS` keyed by `CategoryPlan`,
    `APPLE_UPGRADE_PRODUCT_ID`). Added to the barrel `index.ts`. Package stays dependency-free.
  - Backend `constants/plan.ts` is now a shim: re-exports `PaymentPlans` and rebuilds the product IDs
    by layering `APPLE_IAP_*_ID` env overrides on the package defaults — **behaviour unchanged**.
  - Mobile `constants/config.ts` now sources the Apple IDs from the package (was duplicating the
    literal strings); export names/shapes for consumers are unchanged.
  - Mobile `constants/awards.ts` now derives `AWARDS` from the package award maps (keeping only the
    mobile-only `icon`/`color`), removing the re-declared names/points/descriptions.
- **Verification:** `tsc --noEmit` passes for backend, admin, the package, and `astro check` for web;
  mobile typecheck shows only the 7 pre-existing app-level errors (known-issues #1) in untouched
  files. Turbo's native binary crashes (illegal instruction) in this environment, so checks were run
  per-app via the local `tsc`/`astro` binaries instead.
- **Docs synced:** `modules/packages.md` (rename + domain-constant criteria + `plan.ts`),
  `architecture.md`, `modules/backend.md` (constants/ row), `modules/mobile.md`, `api.md`
  (`/plans` source), `features/challenge-payments.md` (plan/product-ID source), `known-issues.md` #2,
  `README.md`, `CLAUDE.md` orientation tree, and new ADR `0002`.

## 2026-06-28 — Refactor: normalize `@healthbingo/types` file naming + cleanup

**Workflow:** 3 (Refactoring — naming consistency, dead-comment removal, doc sync). **Author:** Claude.

- Renamed all 15 `packages/types/src/*.interface.ts` modules to drop the `.interface` suffix
  (`bingoCard.ts`, `challenge.ts`, `user.ts`, …) via `git mv`, so every file matches the existing
  `awards.ts` and the name accurately reflects that these modules export enums + `const` maps, not
  just interfaces. Updated `index.ts` (barrel) and the two intra-package imports
  (`participant.ts` → `./challenge`, `common.ts` → `./user`). No exported identifier changed.
- `common.ts`: removed a stray empty `//` line, condensed the multi-line `AuthRequest` locator note
  to a single line, and switched double-quotes to single-quotes (matching the rest of the package).
- `bingoTask.ts`: removed the inline `// Array of UUID strings` comment (CLAUDE.md bans inline
  explanatory comments; `card_ids: string[]` is self-describing and UUID-as-`string` is the uniform
  convention for every id field in the package).
- Confirmed no consumer imports deep paths (`@healthbingo/types/...`), so apps were untouched.
- Updated `docs/modules/packages.md` (new "File naming" note). Verified: `types` clean rebuild
  (no `.interface` leftovers in `dist/`), and `tsc --noEmit` passes for types, backend, admin, web.

## 2026-06-28 — Refactor: collapse backend `interfaces/` to a single barrel

**Workflow:** 3 (Refactoring — remove duplication, sync docs). **Author:** Claude.

- Removed the 14 pure re-export shim files (`src/interfaces/*.interface.ts`, each only
  `export * from '@healthbingo/types'`) and folded the backend-only `AuthRequest` from
  `common.interface.ts` into `src/interfaces/index.ts`. The `interfaces/` directory is now a
  single `index.ts` barrel: `export * from '@healthbingo/types'` plus the `AuthRequest` definition.
- Repointed all ~19 importers that referenced specific shim paths (`../interfaces/<name>.interface`)
  to the barrel `../interfaces`, merging split import statements where a file imported from both.
  No type identifiers changed — every name still resolves through `@healthbingo/types`.
- Updated `docs/modules/backend.md` and `docs/modules/packages.md` (which described the now-removed
  per-name shims) and the locator comment in `packages/types/src/common.interface.ts`.
- Verified: `tsc --noEmit` passes. The 3 pre-existing `no-unused-vars` lint errors in
  `auth.controller.ts` are unrelated to imports and left untouched (out of scope).

## 2026-06-28 — Fix `npm run dev`: restore Turbo workspace resolution + dev log visibility

**Workflow:** 2 (Bug fix — dev tooling). **Author:** Claude.

- `package.json`: added `"packageManager": "npm@11.8.0"`. Turbo 2.x refused to resolve the
  workspace graph without it (`Could not resolve workspaces. Missing packageManager field`), so
  `npm run dev` aborted before scoping any package.
- `turbo.json`: added `"ui": "tui"` so persistent `dev` tasks render Turbo's interactive
  dashboard (per-task running/errored status + scrollable per-app log panes), instead of the terse
  `cache bypass, force executing <hash>` stream that hid each app's ports, `console.log` output, and
  startup crashes.
- Verified: all three dev servers start individually — backend `:3000`, admin `:8080`, web `:4321`.

## 2026-06-27 — Sync from `bingo`: Apple IAP + Sign in with Apple

**Workflow:** 2 (Feature update — code sync from the upstream `bingo` repos). **Author:** Claude.

Diff-driven sync (current `bingo` vs current `healthbingo`) so the monorepo adaptations
(`@healthbingo/*` shims/wiring, removed cruft) were preserved. The shared domain types were
**unchanged** by the upstream commits (verified: `awards` identical; `common`/`progress` differ only
by the prior package adaptation), so no `@healthbingo/types` change was needed.

### Backend (synced + verified `tsc --noEmit` passes)
- New: `services/appleIap.service.ts` (App Store receipt verification, prod→sandbox `21007`
  fallback) and `services/challengeActivation.service.ts` (`activateChallengeAfterPayment`, shared
  by the Stripe webhook and Apple IAP).
- Updated: `controllers/payment.controller.ts` (+`verifyApplePayment`), `routes/payment.route.ts`
  (+`POST /api/payment/apple/verify`), `schemas/payment.schema.ts` (+`verifyApplePaymentSchema`),
  `services/appleAuth.service.ts` (multi-audience iOS/Android), `constants/plan.ts`.
- `apps/backend/.env.example`: added `APPLE_CLIENT_ID`, `APPLE_SERVICE_ID`, `APPLE_IAP_SHARED_SECRET`,
  `APPLE_IAP_{PREMIUM,PRO,UPGRADE}_ID`.

### Mobile (synced; `tsc --noEmit` matches bingo exactly — 0 new errors)
- New: `services/iap.service.ts` (`react-native-iap`), `utils/appleAuth.ts`.
- Updated: `components/auth/AppleSignInButton.tsx`, `components/play-challenge/UpgradeToProModal.tsx`,
  `constants/config.ts` (API base → production), `screens/auth/{SignIn,SignUp}.tsx`,
  `screens/create-challenge/PayChallenge.tsx`, `services/{index,payment}.ts`, `utils/index.ts`.
- `package.json`: +`react-native-iap@^12.16.2`, `react-native-sound` `0.13.0`→`0.11.2` (kept the
  `@healthbingo/*` `file:` deps). Ran `npm run mobile:install`.
- Native: `App.tsx`, `android/{app/build.gradle,gradle.properties}`, `ios/{Podfile,project.pbxproj,
  HealthBingo.entitlements}` — **New Architecture disabled**, Apple Sign In + IAP entitlements.

### Not synced (intentional)
- `apps/mobile/src/utils/date.utils.ts` (upstream pure helpers unchanged; kept the
  `@healthbingo/utils` re-export). Cruft (`.cursor`, `.vscode`, `CLAUDE.md`, `package-lock.json`).
- Per-app versions left at healthbingo's `1.2.0` (ahead of bingo) — not downgraded.

### Docs synced
- New `docs/features/challenge-payments.md`; updated `api.md` (full `/api/payment` route table),
  `modules/backend.md` (+appleIap/challengeActivation), `modules/mobile.md` (iap service,
  `react-native-iap`, New Architecture disabled, entitlements).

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
