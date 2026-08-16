# 0005 — Mobile environment config: build-time swap over flavors/schemes

- **Status:** Accepted
- **Date:** 2026-07-22

## Context
`apps/mobile` had no environment system: `src/constants/config.ts` (now `src/config/index.ts`) hardcoded the backend URL, Stripe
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
- `env/stage` and `env/prod` shipped as `REPLACE_ME_*` placeholders until the real Firebase
  files/values were dropped in — a release prerequisite. **Done 2026-08-04** (see amendment).
- A distinct dev bundle id for side-by-side installs remains a possible future addition (would use a
  flavor/suffix for dev only, orthogonal to this decision).

## Amendment — 2026-08-04: `dev` no longer points at `health-bingo-a4f88`

The decision itself is unchanged; only the projects it selects between have moved.

The `health-bingo-a4f88` Firebase/GCP project referenced in **Context** has been **deleted** (its
committed service-account key was a live credential — `docs/firebase-setup.md`). Deleting it made the
"keep dev unchanged" goal in Context obsolete: there was no longer an old project for dev to point at.

- `env/dev/` now targets **`healthbingo-stage`**, the same project as `env/stage/`. Dev survives as the
  *committed default* — the thing a fresh clone builds without running `set-env.mjs` — not as a
  distinct Firebase project.
- `env/stage/` → `healthbingo-stage`, `env/prod/` → `healthbingo-production`. All `REPLACE_ME_*`
  sentinels are gone.
- The RTDB region changed with the projects: old `asia-southeast1.firebasedatabase.app` → default
  `firebaseio.com`. This affects the backend's `FIREBASE_DATABASE_URL` config var as well as these
  client files.
