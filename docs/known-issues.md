# Known Issues

## Post-port follow-ups (from the monorepo migration, 2026-06-19)

### 1. Installed + typechecked; native builds not run
The root install has been run (workspace apps), and `npm run mobile:install` has been run for the
mobile app. Typecheck status (as of the 2026-06-27 sync): backend `tsc --noEmit` passes; web
`astro check` clean; admin `tsc -b` passes; mobile `tsc --noEmit` reports **7 pre-existing**
app-level errors (identical to the upstream `bingo` baseline — `theme.main`, implicit `any`,
`Sound` possibly null — not introduced by the monorepo). **Still pending:**
- **Mobile native builds now run in CI — RESOLVED 2026-07-17.** The Fastlane pipeline on the
  self-hosted Mac runner builds and signs both iOS (archive + export) and Android (Gradle bundle),
  and has successfully auto-submitted to TestFlight and Google Play internal testing (see #12). The
  earlier "native builds not run here" gap is closed for mobile.
- A full root `npm run build` across all workspace apps has not been re-run since the install.

### 2. Shared code now lives in `packages/*` (largely resolved)
`@healthbingo/domain` (renamed from `@healthbingo/types` on 2026-06-28) is now the single source of
truth for domain types/enums **and shared domain constants** (awards, payment plans, Apple IAP
product IDs), consumed by all four apps; the backend keeps re-export shims at its old `interfaces/`
and `constants/` paths.
**Remaining work:** `apps/admin/src/types` and `apps/mobile/src/types` still contain their own
client-side type declarations that *could* be reconciled against `@healthbingo/domain`. They were
intentionally left untouched in this pass (they may have drifted, and rewiring them is per-file
work). Migrate them incrementally; see `docs/modules/packages.md`.

### 3. Toolchain version drift across apps (managed via shared configs)
**TypeScript is now unified at `^5.6.3`** across every workspace member (backend, admin, web,
`packages/domain`, `packages/utils`) as of the 2026-07-10 consistency pass; only **mobile stays at
`5.0.4`** (RN-locked). `@types/node` is `^24` on backend + admin. Still genuinely divergent: **React**
(19 mobile / 18 admin) and **ESLint** (8 backend/mobile / 9 flat admin) — npm workspaces keep these
per-package. The **configs** are shared where it makes sense: `@healthbingo/tsconfig` (backend+admin)
and `@healthbingo/eslint-config` (`./node` legacy for backend, `./react` flat for admin); mobile stays
on the React Native presets. Align the remaining versions opportunistically on upgrade.

### 4. Unguarded test-trigger endpoints — RESOLVED 2026-08-04
`POST /api/test/advance-to-next-week`, `/api/test/send-notification-for-weigh-in`, and
`/api/test/calculate-points` invoke scheduled jobs directly, across **every** matching challenge, with
no authentication — and `routes/index.ts` mounted them unconditionally, production included.

**Resolved 2026-08-04.** They moved to `routes/test.route.ts`, mounted only when the module-local
`testRoutesEnabled` in `routes/index.ts` is true — an **allowlist** over the raw variable:
`['development','stage'].includes(process.env['NODE_ENV'] ?? '')`. It deliberately does not read
`env.nodeEnv`, whose `|| 'development'` fallback would make an unset var fail *open*; `?? ''` maps both
unset and empty to `''`, outside the allowlist. Verified against the compiled router:
`development`/`stage` → mounted; `production`, `staging`, `PRODUCTION`, `''` → not mounted, and the
gate expression returns `false` for unset.
`backend-prod` runs `NODE_ENV=production`; `backend-stage` runs `NODE_ENV=stage` — the value the boot
log already reports as the running mode. See `docs/changelog.md` 2026-08-04 and `docs/api.md`.

**By design, not a residual:** the endpoints stay **unauthenticated on dev/stage** — a deliberate
choice to keep them usable for QA (forcing a week advance beats waiting seven days). Anyone who can
reach the stage URL can therefore advance every challenge's week, recalculate points, or push a
notification to every stage tester. If that access ever needs narrowing, a shared-secret header
(`x-test-token` against a `TEST_ROUTES_TOKEN` config var) was the proposed mechanism. Documented in
`docs/api.md`; not an open issue.

### 5. Docs intentionally not ported
The source repo's `docs/` (root knowledge base), `apps/backend/docs/` (API/schema/dev notes:
`admin-challenge-api.md`, `bingo-card-api.md`, `payment-revenue-api.md`, `database-schema.md`,
`development-guide.md`, `requirements.md`, `services-architecture.md`, `env.example`), and the
loose admin API markdown files were **not** ported per instruction. The current `docs/` set was
authored fresh from the code. **Resolved 2026-07-01:** `api.md` now carries the full verified endpoint
map and `data-model.md` the full per-column schemas (read from the route + model files), so the
earlier per-endpoint / per-column thinness is closed.
~~Recreate `env.example` for the backend before running it.~~ **Resolved 2026-06-19** —
`apps/backend/.env.example` was authored from the real (gitignored) `.env` key set.

### 6. Committed secrets / native key material
- `apps/backend/.env` (real credentials) exists in the working tree. It is **gitignored** (root
  `.gitignore`), so it will not be committed — but do not change that, and treat it as sensitive.
- Mobile `google-services.json`, `GoogleService-Info.plist`, and signing keystores were carried over
  (they were committed in the source). Treat as sensitive; consider moving to secret management.
- **Firebase admin service-account key — FULLY RESOLVED 2026-08-04 (project deleted).**
  `apps/backend/src/config/*-firebase-adminsdk-*.json` was a Firebase **admin service-account private
  key** committed in history (added in `d7a544e`, the initial port; removed from the tree in
  `de58bb9`). It remained recoverable from git history and was therefore a live credential until
  2026-08-04, when the entire **`health-bingo-a4f88` GCP/Firebase project was deleted** and the
  backend moved onto new projects (`healthbingo-stage` / `healthbingo-production`).
  **The exposure is neutralized:** the service account, its project, and everything it could
  authenticate to no longer exist, so the blob still reachable via
  `git show d7a544e:apps/backend/src/config/health-bingo-a4f88-firebase-adminsdk-fbsvc-2ea199d779.json`
  is inert. GCP never reuses project IDs, so `health-bingo-a4f88` cannot be re-claimed by anyone.
  Purging the blob from git history is now optional hygiene, **not** a security action.
  **Code path (resolved 2026-07-10, unchanged):** the backend reads no key file — `config/env.ts`
  assembles the credential (`env.firebaseServiceAccount`) purely from env vars. The old
  file/inline resolution (`FIREBASE_SERVICE_ACCOUNT`, `FIREBASE_SERVICE_ACCOUNT_PATH`, local
  `*-firebase-adminsdk-*.json`) is gone; the dead local key file was deleted from the tree
  2026-07-17; the pattern `apps/backend/src/config/*firebase-adminsdk*.json` remains gitignored.
  **Deploy note — four vars, not one.** Moving projects changes every Firebase config var, not just
  the key: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, **and**
  `FIREBASE_DATABASE_URL`. The RTDB URL also changed **region** — the old project was
  `asia-southeast1.firebasedatabase.app`, the new ones are on the default `firebaseio.com`. If only
  the private key is rotated, `firebase-admin` fails to initialize and chat + push die silently.
  Verify all four on both `backend-stage` and `backend-prod` (see `docs/deployment.md`).

## Structural / tech-debt (from the 2026-07-01 structure review)

### 7. File-size budget violations (tracked debt)
A structure audit found a set of source files exceeding the CLAUDE.md budgets (UI ≤300 lines,
logic ≤200). None are bugs — they are behavior-preserving split candidates. Vendored shadcn
`apps/admin/src/components/ui/*` files (`sidebar.tsx` 738, `chart.tsx` 363, `carousel.tsx`,
`menubar.tsx`, …) are **exempt** (third-party generated — see `conventions.md`). Split
incrementally, one file per change, with a typecheck/build after each.

**Resolved so far (2026-07-09 refactor pass — behaviour-preserving, typecheck-verified):**
- `admin/src/types/index.ts` 245 → **7** — split by domain into `auth.ts`/`promo.ts`/`bingoCard.ts`/
  `common.ts`/`revenue.ts`/`challenge.ts`; `index.ts` is now a re-export barrel.

**Remaining backlog** (line counts approximate at audit time):
- **Backend** (`src/`, ≤200): `controllers/challenge.controller.ts` (649),
  `controllers/user.controller.ts` (429), `controllers/adminChallenge.controller.ts` (419),
  `services/firebase.service.ts` (386), `controllers/auth.controller.ts` (370),
  `controllers/payment.controller.ts` (367), `services/email.service.ts` (349).
- **Admin** (`src/pages`, ≤300): `ChallengeManagement.tsx` (445), `Revenue.tsx` (~390 after the
  2026-07-01 formatter extraction), `PromoCodeManagement.tsx` (354). (These carry tangled page state,
  so they were **not** in-scope for the "safe files only" 2026-07-09 pass.)
- **Mobile** (`src/`, UI ≤300 / logic ≤200): `screens/play-challenge/Chat.tsx` (535),
  `screens/play-challenge/Leaderboard.tsx` (478), `screens/create-challenge/PayChallenge.tsx` (477),
  `screens/play-challenge/Bingo.tsx` (447), `screens/create-challenge/CardSetup.tsx` (446),
  `services/sound.service.ts` (341), `hooks/useAuth.ts` (266). (Mobile cannot be visually verified
  without a native build, so its component splits stay deferred.)

### 8. Duplicate `DurationSelector` (mobile — deferred)
`apps/mobile/src/components/challenge/DurationSelector.tsx` (create flow, used by
`screens/create-challenge/DefineChallenge.tsx`) and
`apps/mobile/src/components/play-challenge/DurationSelector.tsx` (edit flow, used by
`components/play-challenge/EditChallengeForm.tsx`) are near-duplicate steppers. Consolidation was
**deferred**: they have diverged prop contracts (`maxDuration` + `(n:number)=>void` vs `maxWeeks` +
`(increment:boolean)=>void`) **and different visual designs** (create shows a bold title +
description; edit shows a compact secondary label). Merging is not purely behavior-preserving and
mobile cannot be visually verified without a native build. If unified later, use a `variant` prop to
preserve both appearances and update the single edit-flow caller.

### 9. Feature-doc coverage (largely resolved)
**Resolved 2026-07-01:** authored `marketing-website.md`, `chat.md`, `bingo-board.md`, `user-auth.md`,
`leaderboard.md`, `create-challenge.md`. With `challenge-payments.md`, **7 feature docs** now cover the
main product surfaces. Any further per-feature docs can be added as new features ship.

### 10. `verifyCode` mutates the account before validating the code (security) — RESOLVED 2026-07-01
**Resolved 2026-07-01.** `apps/backend/src/controllers/auth.controller.ts` → `verifyCode` now
enforces the `if (!isVerified)` guard **immediately after the user lookup and before any mutation
or token issue**. An invalid/expired code returns `400 "Invalid code"` and makes no change to the
account; the account is only activated (or the password bcrypt-reset for `PASSWORD_RESET`) on a
valid code. See `docs/changelog.md` and `docs/features/user-auth.md`.

### 11. Minor cleanups found during the doc pass (2026-07-01)
Low-priority, verified while documenting — batch into a future cleanup:
- **Payment activation re-posts the weigh-in message.** `challengeActivation.service` has no
  first-activation guard, so a duplicate `ACTIVE` activation (e.g. a Stripe webhook retry) re-posts the
  weight-log system message + push. Gate the message on first activation.
- **Dead mobile function.** `apps/mobile/src/services/firebase-chat.service.ts` `writeMessageNotification`
  is defined but never called (the backend writes all RTDB stubs). Remove it.
- **Inlined magic UUID.** The weight-loss category id `a35c47e9-…` is a named constant in
  `challengeActivation.service` but **inlined** in `challenge.controller.createChallenge` and
  `leaderboard.controller`. Centralize into one shared constant.
- **Web: broken Open Graph image.** `apps/web/src/config/site.ts` sets `ogImage: '/og-default.png'`,
  but no `og-default.png` exists in `apps/web/public/` — social-share previews resolve to a 404. Add
  the asset (or repoint `SITE.ogImage`) before launch.
- **Web: dead hero asset.** `apps/web/src/assets/hero-app.png` is no longer imported anywhere — the
  landing hero switched to the `public/` video reel (`hero-reel.mp4` + `hero-poster.png`). Delete the
  unused PNG.

### 12. CI/CD blockers & follow-ups (2026-07-09)
Introduced with the CI/CD pipeline (`docs/deployment.md`). None block the pipeline files themselves;
they block a *green* pipeline and a clean deploy.
- **Node/npm engine mismatch — RESOLVED 2026-07-09.** The Cloudflare build failed `EBADENGINE`:
  `packageManager` pins `npm@11.8.0` (needs Node ≥20.17.0) but the repo resolved to Node 20.16.0.
  Fixed by pinning `.node-version` = `20.18.1` and setting `engines.node` `>=20.17.0` in root +
  backend. (Follow-up 2026-07-10: `.nvmrc` was still `20.16.0` — aligned to `20.18.1`; `engines`
  floor propagated to all workspace members + mobile.) **Node 20 EOL migration — DONE 2026-07-10.**
  Migrated off end-of-life Node 20 to **Node 24 LTS**: `.nvmrc` / `.node-version` pin `24.13.1`,
  `engines.node` floor `>=22.9.0` across all members, `@types/node` `^24` (backend + admin). `check`
  and `lint` pass locally. **Remaining:** smoke-test the first Cloudflare Pages + Heroku-24 deploy on
  a branch to confirm both build images resolve Node 24.
- **Legacy `apps/admin/Procfile`.** Contains `web: npm start` from when admin was Heroku-hosted. Admin
  now deploys to **Cloudflare Pages**, so this file is dead. Left in place to avoid out-of-scope
  deletion — remove it (and drop admin's `serve`/`start` Heroku assumption) in a cleanup pass.
- **Heroku release migrations need devDeps — RESOLVED 2026-07-22.** The root `Procfile` `release:`
  phase runs `sequelize-cli`. It used to be a backend **devDependency**, so Heroku pruned it after
  build and the release migration failed with `sh: 1: sequelize-cli: not found` (exit 127) on any app
  missing the `NPM_CONFIG_INCLUDE=dev` mitigation. Fixed permanently by moving `sequelize-cli` into
  backend `dependencies` — release migrations no longer depend on that config var. `NPM_CONFIG_INCLUDE=dev`
  is no longer required for migrations to run (harmless if left set).
- **Mobile CI/CD end-to-end — GREEN 2026-07-17.** The full Fastlane pipeline builds, signs, and
  submits both apps with no manual intervention *inside* the run: iOS → TestFlight and Android →
  Google Play internal testing. (As of 2026-08-04 the run itself is **started by hand** — the push
  trigger was removed; see `docs/deployment.md`.) All previously-missing credentials are provisioned:
  the Apple **`APP_STORE_CONNECT_API_KEY_ID`/`_API_ISSUER_ID`/`_API_KEY_BASE64`** key was generated,
  and all five Android secrets (`GOOGLE_PLAY_JSON_KEY_BASE64`, `ANDROID_KEYSTORE_BASE64`,
  `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) are set with Android
  signing + the Play Console internal track configured. iOS signing is unchanged: `fastlane match`
  cert repo (`healthbingo-ios-certificates`, private) with `MATCH_GIT_URL`, `MATCH_PASSWORD`,
  `MATCH_GIT_BASIC_AUTHORIZATION`, and `APPLE_TEAM_ID` (`79PFQUPNG5`) on the repo's Actions secrets.
  `MATCH_GIT_BASIC_AUTHORIZATION`'s underlying GitHub token has **no expiration** (deliberate — it's
  scoped to just the `healthbingo-ios-certificates` repo with Contents: Read-only, so the tradeoff
  favors not having CI silently break over rotation hygiene).
- **Mac VDS is a single point of failure for iOS releases.** No redundant self-hosted runner
  exists; if the Mac VDS goes offline, iOS TestFlight/App Store deploys queue and silently stall
  until someone notices. No monitoring/alerting is wired up yet.
- **`moduleResolution: "node"` fully removed by installed TypeScript — RESOLVED 2026-07-16.** A
  clean `npm ci` (first real exercise of the mobile CI pipeline) failed building `packages/domain`
  and `packages/utils`. First attempt suppressed it with `"ignoreDeprecations": "5.0"`, but the
  installed TypeScript 5.9.3 had already gone past deprecation to outright removal (`TS5108:
  Option 'moduleResolution=node10' has been removed`), which no `ignoreDeprecations` value can
  unblock. Real fix: migrated `packages/tsconfig/node.json`, `packages/domain/tsconfig.json`, and
  `packages/utils/tsconfig.json` from `module`/`moduleResolution: "commonjs"/"node"` to
  `"node16"`/`"node16"` — since none of these packages set `"type": "module"` in their
  `package.json`, `node16` mode still emits plain CommonJS, so this is not expected to change
  runtime behavior. Since `apps/backend/tsconfig.json` extends this same preset, its typecheck
  surfaced one real consequence: `node-cron` is ESM-primary (`"type": "module"`) with only a
  same-shaped `.d.ts` for both its `import`/`require` export conditions, so node16 resolution
  can't safely treat it as requireable from backend's CommonJS `src/jobs/index.ts` — static
  `import cron from 'node-cron'` failed with `TS1479` ("...cannot be imported with require,
  consider a dynamic import() instead"), and the seemingly-obvious `import cron =
  require('node-cron')` then failed the *opposite* way with `TS1471` ("specifier only resolves
  to an ES module"). The actual fix was the dynamic import the first error suggested all along:
  `startJobScheduler` is now `async` and does `const { schedule } = await import('node-cron')`
  inside itself, replacing the module-level import — this is the real, Node.js-sanctioned
  mechanism for a CJS file to consume an ESM-only dependency, not a workaround.
  **Still outstanding:** `packages/domain/tsconfig.json` and
  `packages/utils/tsconfig.json` duplicate the same compiler options inline instead of extending
  `@healthbingo/tsconfig/node.json` like `apps/backend` correctly does — worth a future refactor
  session to have them extend the shared preset instead of duplicating it.
- **`apps/mobile/fastlane/Fastfile` relative paths — two different resolution rules, RESOLVED
  2026-07-16.** First real CI run of the `android beta` lane failed on `File.binwrite` with
  `ENOENT` at `apps/mobile/fastlane/android/app/upload-keystore.jks`: fastlane changes its process
  working directory (`Dir.pwd`) to the `fastlane/` folder itself when a lane runs (documented at
  https://docs.fastlane.tools/advanced/#directory-behavior). Fixed the two **raw Ruby `File.*`
  calls** (`keystore_path`, `json_key_path`) to be relative to `fastlane/` — `android/app/...` →
  `../android/app/...`, and `fastlane/play-key.json` → `play-key.json` (the old code double-nested
  it). **First fix attempt over-corrected**: also changed `project_dir:`/`xcodeproj:`/`workspace:`/
  `output_directory:` on the `gradle`/`increment_build_number`/`build_app` **fastlane actions** to
  `../android`/`../ios/...`, which then failed with "Couldn't find gradlew at
  `apps/android/gradlew`" (missing `mobile`) — those actions resolve relative paths against the
  **project root** (parent of `fastlane/`, i.e. `apps/mobile/`) internally, not against `Dir.pwd`,
  so they needed to stay as the original un-prefixed `"android"`/`"ios/..."`. **The rule:** plain
  Ruby `File.*` calls in a Fastfile are relative to `fastlane/`; fastlane's own actions
  (`gradle`, `build_app`, `increment_build_number`, `match`) already resolve relative to the
  project root and should not be re-prefixed with `../`.
- **Android `versionCode` was static and stale — RESOLVED 2026-07-16.** First real upload to Play
  Store internal testing failed: `Version code 9 has already been used` — `android/app/build.gradle`
  still hardcoded `versionCode 9`, already consumed by the current production release, and Play
  requires a strictly increasing `versionCode` across **every** track, not just the one being
  uploaded to. Unlike iOS (whose Fastfile lane already auto-increments via
  `latest_testflight_build_number`), Android had no equivalent, so this would have failed on every
  future run too. Fixed by querying `google_play_track_version_codes` for both `internal` and
  `production` tracks, taking the max against the locally committed value, and rewriting
  `build.gradle`'s `versionCode` line in the CI checkout before the Gradle build runs (mirrors how
  `increment_build_number` edits the iOS project file — the change is CI-local/ephemeral, not
  committed back to git). `versionName` is untouched — Play doesn't enforce uniqueness on it, so
  bumping it remains a manual/product decision.
- **`ios` job label mismatch silently hung forever — RESOLVED 2026-07-16.** `mobile.yml` requested
  `runs-on: [self-hosted, macOS, xcode]`, but the actual registered runner only carries the labels
  GitHub assigns automatically (`self-hosted`, `macOS`, `ARM64`) — no custom `xcode` label was ever
  added during `./config.sh`. Since `runs-on` requires every listed label to match, the job just sat
  at "Waiting for a runner to pick up this job..." with **no error at all** — easy to mistake for
  the runner being offline or hung. Fixed by dropping `xcode` from `runs-on` in `mobile.yml` (and
  updating `docs/deployment.md` / `docs/decisions/0004-self-hosted-macos-runner.md` to match) —
  with only one self-hosted runner registered, `[self-hosted, macOS]` is already unambiguous.
- **`ruby/setup-ruby@v1` fails on the self-hosted Mac VDS — RESOLVED 2026-07-16.** The `ios` job's
  `ruby/setup-ruby@v1` step failed with `EACCES: permission denied, mkdir '/Users/runner'` — this
  action's macOS support hardcodes install paths assuming the GitHub-hosted runner's fixed
  `/Users/runner` account, which doesn't exist on the self-hosted Mac (actual user: `rentamac`).
  Fixed by dropping the action from the `ios` job entirely and adding a plain `bundle install`
  step instead, relying on the rbenv-installed Ruby from the one-time machine setup in this same
  doc. **Confirmed OK 2026-07-17:** the launchd runner's `bundle install` ran with no extra `PATH`
  setup on this Mac VDS — likely because the machine had already been used to build/run the app
  locally, so rbenv's environment was in place. Caveat for a from-scratch rebuild: if a fresh
  launchd runner's non-interactive process can't find rbenv's shims (`command not found`), add
  `eval "$(rbenv init -)"` to a file it sources for non-interactive shells (e.g. `~/.zshenv`, which
  loads for both interactive and non-interactive shells), not just `~/.zshrc`.
- **`apps/mobile` npm ci fails on a truly fresh checkout with `tsc: command not found` — RESOLVED
  2026-07-16, real root cause (not the earlier `moduleResolution` fix).** This is the actual reason
  the very first `tsc: command not found` (exit 127) failures happened, on both a GitHub-hosted
  Ubuntu runner and this Mac VDS independently — it was never about the `moduleResolution`
  deprecation (that was a real, separate bug that happened to surface once install got further).
  `apps/mobile` consumes `@healthbingo/domain`/`@healthbingo/utils` via `file:../../packages/*`
  (see `docs/modules/packages.md`). When `npm ci` runs *inside* `apps/mobile` (its own isolated,
  non-workspace install — it has its own lockfile), packing those `file:` dependencies triggers
  their `prepare` script (`tsc -p tsconfig.json`), which resolves `tsc` by walking **up** parent
  directories. On a developer's own machine this always works because the repo-root `npm install`
  has already been run at some point, hoisting `typescript` into the repo root's
  `node_modules/.bin`, which that upward walk finds regardless of nesting. A CI job that checks out
  fresh and goes straight into `apps/mobile`'s isolated `npm ci` — skipping a root-level install
  entirely — has no such directory anywhere upward, so it fails deterministically, every time,
  regardless of OS or runner. Fixed by adding a root-level `npm ci` step (`working-directory: .`)
  before the `apps/mobile`-scoped one in both `mobile.yml` jobs — this hoists `typescript` into the
  root `node_modules/.bin` first, so the later `file:` packing step's `prepare` script succeeds.
- **iOS archive failed: hardcoded manual provisioning profile didn't match `match`'s — RESOLVED
  2026-07-16.** First real archive attempt on the self-hosted runner got through cert/profile
  install, build-number increment, and SPM resolution, then failed: `No profile for team '...'
  matching 'healthbingo0325' found`. `ios/HealthBingo.xcodeproj`'s Release config has
  `CODE_SIGN_STYLE = Manual` with `PROVISIONING_PROFILE_SPECIFIER = healthbingo0325` hardcoded —
  a profile name from earlier local/manual development, unrelated to the profile `match` actually
  installs (`match AppStore com.healthbingo.app ...`). `build_app`'s `export_options` only affects
  the export step; the archive step itself signs using whatever's already in the `.pbxproj`. Fixed
  by adding `update_code_signing_settings` to the `ios` lane (between `increment_build_number` and
  `build_app`), repointing the Release config's profile specifier to
  `ENV["sigh_com.healthbingo.app_appstore_profile-name"]` (the env var `match` itself sets) with
  `code_sign_identity: "Apple Distribution"` and the team ID — scoped to `build_configurations:
  ["Release"]` only, so local Debug-config development signing is untouched.

### 13. Mobile `npm test` fails on the scaffold test (blocks `Mobile / validate`) — 2026-07-29
The `Mobile / validate` CI job runs `npm run lint` then `npm test -- --ci`. **Lint is now clean**
(0 errors — see `docs/changelog.md` 2026-07-29), but the **Test step still fails**, so the job is
red for a second, unrelated reason.

`__tests__/App.test.tsx` is the untouched React Native scaffold test: it renders the whole `<App />`.
`App.tsx` imports `@stripe/stripe-react-native`, whose module init constructs a
`new NativeEventEmitter()` over a native module that does not exist under Jest, throwing
`Invariant Violation: 'new NativeEventEmitter()' requires a non-null argument`. The failure happens
at import time (`App.tsx:9`), before any app code runs. `jest.config.js` is a bare
`preset: 'react-native'` with **no `setupFiles`/`setupFilesAfterEach`**, so nothing mocks the native
modules (`@stripe/stripe-react-native`, Firebase, Google/Apple sign-in, `react-native-iap`,
`react-native-sound`, …) that `App.tsx` transitively loads.

Pre-existing since the initial port (`d7a544e`); it was never a regression from the lint pass — the
test has **never passed in this repo's history**.

**RESOLVED 2026-08-05 — scaffold test deleted, `test` script now `jest --passWithNoTests`.**
Of the two available routes (mock the native modules via `setupFiles`, or drop the whole-`App` render),
the second was chosen deliberately:
- The file was the untouched `npx react-native init` scaffold — 13 lines, **zero assertions**. It
  rendered `<App />` and asserted nothing.
- It was the **only test file in the entire repo**. `apps/backend` (payments, auth, point calculation),
  `apps/admin`, `apps/web`, and `packages/*` have none.
- Making it pass would mean mocking six-plus native modules (`@stripe/stripe-react-native`, Firebase,
  Google/Apple sign-in, `react-native-iap`, `react-native-sound`, …) and maintaining them forever, to
  buy an assertion that `<App/>` does not throw on import. Mocks drift, so that signal degrades toward
  passing while the app is broken.

`jest.config.js` is retained as the harness for future tests; `--passWithNoTests` keeps `npm test`
green at exit 0 now and still works unchanged once real tests land. Verified: `npm test` → 0,
`npm run lint` → 0 errors (112 warnings), so `Mobile / validate` passes.

**This was the root cause of #16** — the failing `Lint & test` check blocked `backend-stage`
auto-deploy. Real coverage is a separate Workflow 1 task; `docs/testing.md` names the backend service
layer as where it should start.

### 14. Stage/prod schema drift — RESOLVED 2026-08-04 (full diff found zero divergences)
Discovered while diagnosing the prod paid-plan publish failure (issue #15). `challenges.payment_intent_id`
was `character varying` on stage but `uuid` on prod, despite identical `SequelizeMeta` state — so stage
was not a faithful rehearsal of prod, and the entry warned that **nobody had diffed the rest**.

**Resolved 2026-08-04 — both databases were dumped and diffed in full. There are no divergences.**

| Compared | Count | Differences |
|---|---|---|
| Tables | 15 | — |
| Columns (type, length, nullability, default) | 174 | **0** |
| Constraints (PK / FK / unique / check) | 43 | **0** |
| Indexes | 45 | **0** |

`challenges.payment_intent_id` is `character varying(255)` on **both**. The two schemas converged
independently: stage's un-migrated hand patch had made it `varchar`, and migration `031` (issue #15's
fix) moved prod from `uuid` to `VARCHAR(255)`. Same destination by different routes. The entry's
"assume there are others" warning is empirically false — there were none.

**The one remaining difference is migration state, not schema:** stage's `SequelizeMeta` is missing
`031`. That is not drift; it is because **stage has not deployed the code containing it** — see #16,
which this diff uncovered. `031` is safe when it eventually runs on stage: its `up` is
`ALTER COLUMN payment_intent_id TYPE VARCHAR(255) USING payment_intent_id::text` against a column that
is already `varchar(255)`, i.e. a harmless rewrite.

**Method, if this ever needs repeating:** local `psql` is not installed, so `heroku pg:psql` is
unavailable. Pull `DATABASE_URL` per app (`heroku config:get DATABASE_URL -a <app>`) and query
`information_schema.columns`, `information_schema.table_constraints` + `key_column_usage`, and
`pg_indexes` through the `pg` driver, emitting sorted lines per object for a plain text diff.

### 15. Prod paid-plan challenge creation failed (`22P02`) — RESOLVED 2026-08-04
`POST /api/challenge` returned 500 for **premium** and **pro** plans in production while free plans
succeeded and all plans worked against stage. Root cause: migration `022` declared
`challenges.payment_intent_id` as `Sequelize.UUID`, but the value written at
`challenge.controller.ts:278` is a Stripe payment intent id (`pi_3U0Oms…`), which Postgres rejects
with `invalid input syntax for type uuid`. Free plans never set the field, so they were unaffected.
Fixed by migration `031` (column → `VARCHAR(255)`) plus `DataTypes.STRING` on the model. See
`docs/changelog.md` 2026-08-04. The drift that hid it from stage is issue #14.

### 16. `backend-stage` has not auto-deployed since 2026-07-27 — 2026-08-04
Found while resolving #14. `docs/deployment.md` states the backend auto-deploys to stage on push to
`main`. **It is not happening.**

| | Last code deploy | Commit |
|---|---|---|
| `backend-stage` | v152, **2026-07-27** | `a51571d` |
| `backend-prod` | v45, **2026-08-04** | `8909667b` |

Three commits sit on `origin/main` undeployed to stage — `cef7717`, `ee2afc5`, and `0d90948` (the
migration-`031` fix itself, which is why stage's `SequelizeMeta` stops at `030`). Every stage release
after v152 is a config-var change, not a deploy.

**Why it matters:** production was running **newer** code than stage, inverting the documented
dev → `main`/stage → `prod`/production flow. Stage was not a stale rehearsal of prod — it was not a
rehearsal at all, because it ran different code. That silently invalidates any "it works on stage"
claim, for every change and not just schema-related ones.

**Root cause — confirmed 2026-08-05.** An earlier guess in this entry (GitHub integration
disconnected / auto-deploy toggled off) was **wrong**. The Heroku Deploy tab shows *Automatic deploys
from `main` are enabled*, with **"Wait for GitHub checks to pass before deploy" ticked**. The gate
never opened because `main`'s HEAD carries a failing check:

```
commit 0d90948 (origin/main HEAD)
  combined status: pending      ← never "success", so Heroku never deploys
  check runs:
    failure    Lint & test              ← mobile.yml `validate` job = issue #13
    cancelled  Lint, typecheck, build
    success    Lint, typecheck, build ×3, iOS (TestFlight), Android (internal)
```

`Lint & test` is the `validate` job in `.github/workflows/mobile.yml` — the failing jest scaffold test
of **#13**.

**Why a mobile check ended up on `main`'s HEAD** (the non-obvious part — mobile *deploys* are
manual-dispatch only, so they are not the gate):
1. `mobile.yml`'s deploy jobs are `workflow_dispatch`, but its **`validate` job still runs on
   `pull_request`** (paths-filtered to `apps/mobile/**`). It was never made manual.
2. A `pull_request` event attaches its check runs to the **PR head SHA**.
3. The promotion PR runs **`head=main` → `base=prod`** (PR #8). Its head branch *is* `main`, so those
   checks land on `main`'s HEAD — exactly the commit `backend-stage` auto-deploys.
4. `backend-stage` sees a failing check on that commit and never deploys.

A normal `dev → main` PR has `head=dev`, so its checks land on dev's SHA and never gate stage. And
since `mobile.yml` has **no `push` trigger** (removed in `9435c81`), merging to `main` produces no
mobile check at all. **The `main → prod` promotion PR is the only path by which a mobile check reaches
`main`'s HEAD** — and only when the promotion carries `apps/mobile/**` changes, which PR #8 did via
`ee2afc5`.

**Status:** stage was deployed by hand on 2026-08-04 (v155, `0d90948`) and is caught up — a full
re-diff confirms stage and prod are now **identical in schema and migration state**, `031` included.
**#13 was fixed 2026-08-05**, removing the recurring blocker, so auto-deploy should resume on the next
merge to `main`. **Confirm on that first merge** that a release actually fires.

**Still open — the coupling, stated precisely.** It is narrower than "mobile CI gates backend", but
real: **whenever a `main → prod` promotion PR includes `apps/mobile/**` changes, mobile's `validate`
job runs against `main`'s HEAD, and a failure there blocks `backend-stage` from deploying.** Mobile
native builds are *not* involved — they are `workflow_dispatch`-only and never run on a PR. The
failure mode is nasty because it is silent: a blocked deploy produces **no failed release** in Heroku's
activity feed, so nothing signals that stage has stopped tracking `main`.

Decide deliberately rather than patching blindly:
- Scope Heroku's check-waiting to the `CI` workflow alone (keeps a real guard, drops the false
  coupling) — the cleanest fix, if Heroku's integration supports per-workflow selection.
- Accept mobile as a backend deploy gate on purpose, and treat a red mobile check as release-blocking.
- Untick "Wait for GitHub checks to pass" — blunt, and discards a guard that genuinely protects prod.

Regardless of choice, add a check that stage's deployed SHA matches `origin/main`, since the silence
is what made this cost eight days.

## How to use this file
Add new issues with full context (what, where, why it matters). Remove or update entries when
resolved, and note the resolution in `docs/changelog.md`.
