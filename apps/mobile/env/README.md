# Per-environment mobile config (`apps/mobile/env/`)

Source of truth for the app's `dev` / `stage` / `prod` environments. Each subfolder holds:

| File | Consumed by |
|---|---|
| `google-services.json` | Android build (`android/app/google-services.json`) |
| `GoogleService-Info.plist` | iOS build (`ios/GoogleService-Info.plist`) |
| `app.json` | JS config — generates `src/constants/env.generated.ts` |

`app.json` keys: `apiBaseUrl`, `stripePublishableKey`, `googleWebClientId`, `googleIosClientId`.

## How the environment is selected

`scripts/set-env.mjs <env>` copies the chosen env's files into the active build locations. The
committed default is **dev** (the old `health-bingo-a4f88` Firebase project), so local dev builds work
with no extra step. Fastlane runs the script per lane: `beta` → `stage`, `release` → `prod`.

```
npm run env:dev     # restore the committed dev state
npm run env:stage
npm run env:prod
```

Stage = TestFlight / Play internal. Prod = App Store / Play production. Stage and prod **share** the
store bundle id (`com.healthbingo.app` / package `com.healthbingo`) — they differ only by baked-in
config, not by applicationId. See `docs/features/mobile-environments.md`.

## ⚠️ `stage/` and `prod/` are placeholders

Their `google-services.json`, `GoogleService-Info.plist`, and `app.json` contain `REPLACE_ME_*`
sentinels. Replace them with the real files/values from the **HealthBingo Stage** and **HealthBingo
Production** Firebase projects (download from Firebase console) and the prod backend URL + live Stripe
key before shipping. The `package_name` / `BUNDLE_ID` are already correct — do not change them.

These client Firebase config files are safe to commit (they ship inside the app binary); they are not
the backend service-account key (see `docs/known-issues.md` #6).
