# 0005 — Mobile environment config: build-time swap over flavors/schemes

- **Status:** Accepted
- **Date:** 2026-07-22

## Context
`apps/mobile` had no environment system: `src/config/config.ts` (then in `src/constants/`) hardcoded the backend URL, Stripe
key, and Google client IDs, and the repo shipped a single committed `google-services.json` +
`GoogleService-Info.plist` pointing at the old `health-bingo-a4f88` Firebase project. New **Stage** and
**Production** Firebase projects now exist (`docs/firebase-setup.md`), and the app must ship stage
config to TestFlight / Play internal and prod config to the App Store / Play production, while keeping
**dev unchanged** for local work.

`docs/firebase-setup.md` had earlier suggested Android `productFlavors` + iOS schemes/configurations.

## Decision
Select the environment at **build time** by copying the chosen env's files into the active build
locations, keyed on `APP_ENV ∈ {dev, stage, prod}`:
- Source of truth in `apps/mobile/env/<env>/` (`google-services.json`, `GoogleService-Info.plist`,
  `app.json`).
- `apps/mobile/scripts/set-env.mjs <env>` copies the two Firebase files in place and regenerates
  `src/config/env.generated.ts`.
- Committed default is **dev**; Fastlane runs the script per lane (`beta`→stage, `release`→prod).
- **No product flavors, schemes, or bundle-id suffixes.**

## Rationale
TestFlight and the App Store are the **same app record**, so stage and prod must share the store
bundle id (`com.healthbingo.app` / `com.healthbingo`). Product flavors / applicationId suffixes — the
usual tool for multi-env RN — cannot distinguish stage from prod here, because both ship to one store
listing under one package name. The only axis that *can* differ is the baked-in config, selected by
which Fastlane lane builds. The iOS plist and Android `google-services.json` are read from fixed paths,
so an in-place swap needs zero Xcode/Gradle restructuring.

## Alternatives considered
- **Android productFlavors + iOS schemes/configurations** (the earlier suggestion). Rejected: heavier
  native restructuring, and flavors keyed on applicationId break the shared-store-bundle-id constraint
  for stage vs prod. Flavors would only make sense for a genuinely separate side-by-side install
  (e.g. a `.dev` build), which is out of scope ("keep dev current status").
- **`react-native-config` (.env + native injection).** Rejected for now: adds a native dependency and
  pod/gradle wiring for no gain over a generated TS file, and still wouldn't solve the native Firebase
  file swap, which is the crux.

## Consequences
- Only one env is "active" in the working tree at a time; `npm run env:<env>` (and Fastlane) switch it.
  Committed default stays dev.
- `env/stage` and `env/prod` ship as `REPLACE_ME_*` placeholders until the real Firebase files/values
  are dropped in — a release prerequisite.
- A distinct dev bundle id for side-by-side installs remains a possible future addition (would use a
  flavor/suffix for dev only, orthogonal to this decision).
