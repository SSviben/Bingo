# Per-environment mobile config (`apps/mobile/env/`)

Source of truth for the app's `dev` / `stage` / `prod` environments. Each subfolder holds:

| File | Consumed by |
|---|---|
| `google-services.json` | Android build (`android/app/google-services.json`) |
| `GoogleService-Info.plist` | iOS build (`ios/GoogleService-Info.plist`) |
| `app.json` | JS config — generates `src/config/env.generated.ts` |

`app.json` keys: `apiBaseUrl`, `stripePublishableKey`, `googleWebClientId`, `googleIosClientId`.

## How the environment is selected

`scripts/set-env.mjs <env>` copies the chosen env's files into the active build locations. Every
entry point selects its own env, so you never have to remember which one is active:

| You run | Env baked in |
|---|---|
| `npm run mobile:start` / `mobile:android` / `mobile:ios` | `dev` |
| Fastlane `beta` (TestFlight / Play internal) | `stage` |
| Fastlane `release` (App Store / Play production) | `prod` |

`dev` is also the committed default, so a fresh clone builds without running anything. To switch by
hand — the only way to run stage/prod locally, since the run scripts force `dev`:

```
npm run env:dev     # restore the committed dev state
npm run env:stage
npm run env:prod
```

then launch with `npx react-native start` / `npx react-native run-android` to bypass the wrapper.

Stage = TestFlight / Play internal. Prod = App Store / Play production. Stage and prod **share** the
store bundle id (`com.healthbingo.app` / package `com.healthbingo`) — they differ only by baked-in
config, not by applicationId. See `docs/features/mobile-environments.md`.

## Which Firebase project each env targets

| Env | Firebase project |
|---|---|
| `dev` | `healthbingo-stage` |
| `stage` | `healthbingo-stage` |
| `prod` | `healthbingo-production` |

All three folders hold real values as of 2026-08-04 — the `REPLACE_ME_*` sentinels are gone, and the
original `health-bingo-a4f88` project has been deleted. `dev` and `stage` deliberately share the stage
project; `dev` exists as the committed default so a fresh clone builds without running `set-env.mjs`.

These client Firebase config files are safe to commit (they ship inside the app binary); they are not
the backend service-account key (see `docs/known-issues.md` #6).
