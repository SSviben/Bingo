# Feature: Mobile environments (dev / stage / prod)

How `apps/mobile` selects its Firebase project, backend URL, and third-party keys per build.

## Behavior

One switch, `APP_ENV ∈ {dev, stage, prod}`, drives every environment-varying value:

| Env | Firebase project | Backend | Where it's used |
|---|---|---|---|
| **dev** | `healthbingo-stage` | stage backend | local `npm run mobile:*` — forced by those scripts, and the committed default |
| **stage** | HealthBingo Stage | stage backend | Fastlane `beta` → TestFlight / Play internal |
| **prod** | HealthBingo Production | prod backend | Fastlane `release` → App Store / Play production |

Every entry point forces its own env as its first step, so the env is a property of **the command you
run**, not of working-tree state: the local `start`/`android`/`ios` scripts force `dev`, Fastlane's
`beta` lanes force `stage`, and its `release` lanes force `prod`.

The environment is chosen at **build time** by copying that env's files into the active build
locations. There are no product flavors, schemes, or bundle-id suffixes — stage and prod share the
store bundle id (`com.healthbingo.app` / `com.healthbingo`) because TestFlight and the App Store are
the same app record, and can only differ by baked-in config. See
`docs/decisions/0005-mobile-env-config.md`.

## Files

### `apps/mobile/env/<env>/` — source of truth (all committed)
Three folders `dev/`, `stage/`, `prod/`, each with:
- `google-services.json` — Android Firebase config (copied to `android/app/google-services.json`).
- `GoogleService-Info.plist` — iOS Firebase config (copied to `ios/GoogleService-Info.plist`).
- `app.json` — JS env values: `apiBaseUrl`, `stripePublishableKey`, `googleWebClientId`,
  `googleIosClientId`.

All three folders hold real values as of 2026-08-04 — no `REPLACE_ME_*` placeholders remain. `dev/*`
and `stage/*` both target the **`healthbingo-stage`** Firebase project (dev differs only in that it is
the committed default for local builds); `prod/*` targets **`healthbingo-production`**. Client Firebase
config files are safe to commit — they ship inside the app binary; this is unrelated to the backend
service-account key (`docs/firebase-setup.md`). `env/README.md` documents the folder.

### `apps/mobile/scripts/set-env.mjs` — the switch
Node ESM script, no dependencies. Resolves the mobile root from `import.meta.url`, so its target paths
are independent of the caller's cwd.
- **Input:** `process.argv[2]`, validated against `['dev','stage','prod']` (usage error + exit 1 otherwise).
- **Logic:** `copyFileSync` `env/<env>/google-services.json` → `android/app/google-services.json` and
  `env/<env>/GoogleService-Info.plist` → `ios/GoogleService-Info.plist`; parse `env/<env>/app.json`;
  `writeFileSync` a generated `src/config/env.generated.ts` exporting `APP_ENV`, `API_BASE_URL`,
  `STRIPE_PUBLISHABLE_KEY`, `GOOGLE_WEB_CLIENT_ID`, `GOOGLE_IOS_CLIENT_ID`.
- **Side effects:** overwrites the two active Firebase files + `env.generated.ts`; prints the active env.

### `apps/mobile/src/config/env.generated.ts` — generated, committed
Written by `set-env.mjs`. Header comment marks it auto-generated. Committed with **dev** values so a
fresh checkout / local build needs no extra step; CI regenerates it per lane (an ephemeral working-tree
change, never committed from CI).

### `apps/mobile/src/config/index.ts` — consumer-facing constants
Re-exports `APP_ENV`, `API_BASE_URL`, `STRIPE_PUBLISHABLE_KEY`, `GOOGLE_WEB_CLIENT_ID`,
`GOOGLE_IOS_CLIENT_ID` from `./env.generated` (same export names as before). Env-invariant constants
stay inline: `STRIPE_MERCHANT_IDENTIFIER`, `APPLE_SERVICE_ID`, `APPLE_REDIRECT_URI`,
`APPLE_IAP_PRODUCT_IDS`, `APPLE_IAP_UPGRADE_PRODUCT_ID`, `DEFAULT_TIMEZONE`. It is both the barrel and
the constants file — there is no separate `config.ts`. Every consumer imports config symbols from
`../config` (the `src/constants` barrel no longer re-exports config).

### `apps/mobile/package.json` — scripts
`env:dev` / `env:stage` / `env:prod` → `node scripts/set-env.mjs <env>`, for switching by hand.

The three local run scripts — `start`, `android`, `ios` — each **prefix themselves with
`node scripts/set-env.mjs dev &&`**, so a local run always builds `dev` regardless of what the working
tree was left in. Without this, `set-env` state is sticky: an `env:stage` run days earlier would make
the next `npm run mobile:android` silently build stage against the stage backend. This gives every
build path the same guarantee Fastlane already had — the *command you run* decides the env, never
leftover working-tree state.

To run a non-dev env locally, bypass the wrapper: `npm run env:stage`, then
`npx react-native start` / `npx react-native run-android` directly.

### `apps/mobile/fastlane/Fastfile` — release wiring
Both platforms' shared `build_and_upload` private lane runs `sh("node", "../scripts/set-env.mjs",
options[:env])` as its first step. `beta` lanes pass `env: "stage"`; `release` lanes pass `env: "prod"`
(iOS `upload_action` and Android `track` are passed alongside). `mobile.yml` maps its manual
`target` input to the lane — `ios-appstore`/`android-production` → `release`, `ios-testflight`/
`android-internal` → `beta` — so **the dispatch target, not the branch, decides which env is baked
in**. Dispatching a production target from `main` would ship `main`'s code with prod config; run the
production targets with `--ref prod`. See `docs/deployment.md`.

## Edge cases
- **In-place file overwrite needs no native project change:** the iOS plist is referenced by a fixed
  relative path in `project.pbxproj`, and Android's `google-services.json` is read from a fixed path
  by the google-services Gradle plugin — swapping the file contents is sufficient.
- **Placeholder stage/prod:** until the `REPLACE_ME_*` files are replaced, a stage/prod build compiles
  but Firebase/Google-sign-in won't function — expected, and the real files are a release prerequisite.
- **Windows line endings:** `set-env dev` may leave the active Firebase files and `env.generated.ts`
  flagged `M` by `git status` on Windows (autocrlf), but `git diff` shows no content change — the
  committed blob is byte-identical. Since the local run scripts now invoke `set-env dev` on every
  start, expect to see this routinely; it is noise, not a change to commit.

## Verify
`node scripts/set-env.mjs stage` → `git diff` shows the two Firebase files swap and
`env.generated.ts` holds stage values; `node scripts/set-env.mjs dev` restores dev (no content diff).
`npx tsc --noEmit` stays clean.
