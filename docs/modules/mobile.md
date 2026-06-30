# Module: mobile (`HealthBingo`)

React Native 0.78 (React 19) + TypeScript app. Path: `apps/mobile`.
**Excluded from the npm workspace** — see `docs/decisions/0001-monorepo-structure.md`.

## Responsibilities
The end-user app: sign in, create/join challenges, play the bingo board, log measures, track
progress, chat, receive push notifications, and pay.

## Navigation (`src/navigation`)
`AppNavigator` is the root; it composes per-flow navigators:
`AuthNavigator`, `DashboardNavigator`, `CreateChallengeNavigator`, `JoinChallengeNavigator`,
`PlayChallengeNavigator`.

## Screens (`src/screens`)
Grouped by flow: `Welcome/`, `auth/`, `dashboard/`, `create-challenge/`, `join-challenge/`,
`play-challenge/`.

## Services (`src/services`)
One per backend domain plus device integrations:
`auth`, `user`, `challenge`, `participant`, `bingocard`, `progress`, `measure`, `payment`,
`promo`, `chat`, `firebase-chat`, `fcm`, `notification`, `sound`, and `iap` (Apple In-App Purchase
via `react-native-iap`; the receipt is verified server-side at `POST /api/payment/apple/verify`).
Apple Sign In uses `src/utils/appleAuth.ts` + `components/auth/AppleSignInButton.tsx`.

## Structure (`src/`)
`assets/`, `components/`, `constants/`, `hooks/`, `navigation/`, `provider/`, `screens/`,
`services/`, `store/` (Zustand), `theme/`, `types/`, `utils/`.

## Native config
- Android: `android/` (Gradle; `google-services.json`, signing keystores committed).
- iOS: `ios/` (`Podfile`, `GoogleService-Info.plist`, sound assets, `.xcworkspace`).
- `metro.config.js`, `babel.config.js`, `react-native.config.js`, `app.json`, `Gemfile`.
- Native libs: `@react-native-firebase/*`, Google & Apple sign-in, Stripe, `react-native-iap`,
  image-picker, `react-native-sound` (pinned `0.11.2`), vector-icons.
- **`react-native-iap` flavor selection:** the library declares a `store` flavor dimension
  (`amazon` / `play`). The app module has no flavors, so `android/app/build.gradle` `defaultConfig`
  sets `missingDimensionStrategy 'store', 'play'` to consume the Google Play variant. Without it the
  Android build fails with a variant-ambiguity error at dependency resolution. Switch to `'amazon'`
  only for an Amazon Appstore build.
- **New Architecture is disabled** (`android/gradle.properties` `newArchEnabled=false`; iOS Podfile)
  due to legacy native module compatibility. The iOS app declares the Sign in with Apple +
  In-App Purchase entitlements (`ios/HealthBingo/HealthBingo.entitlements`).

## Install & run (from repo root)
`npm run mobile:install`, then `npm run mobile:start` / `npm run mobile:android` / `npm run mobile:ios`.
Because mobile is outside the workspace, it has its own `node_modules` and `package-lock.json`.

## Metro config (monorepo shared packages)
Mobile consumes the built shared packages `@healthbingo/domain` and `@healthbingo/utils`
(`file:../../packages/*` deps, symlinked into `node_modules/@healthbingo/`). Their source lives
outside the mobile project root, so `metro.config.js` adds `packages/domain` and `packages/utils` to
`watchFolders` and pins `resolver.nodeModulesPaths` to mobile's own `node_modules`. Without the
`watchFolders` entries Metro bundling fails with `Unable to resolve module @healthbingo/domain`.
Both packages are dependency-free and have no nested `node_modules`, so there is no Haste collision
risk. After changing the metro config, restart the dev server with `--reset-cache`. When adding a new
shared package that mobile imports, add its directory to `watchFolders`.

## Sound assets (Android)
`react-native-sound` plays from `android/app/src/main/res/raw/`, and Android resource names must be
**lowercase, no spaces, no subdirectories**. The source files live in `src/assets/sounds/` (original
Epidemic Sound names, in subfolders); the build-consumable copies in `res/raw/` are flat and renamed:

| Source (`src/assets/sounds/…`) | `res/raw/` name |
|---|---|
| `Task Complete/…Bubble Effect 04…` | `task_complete_bubble.mp3` |
| `Task Complete/…Button Press Click…` | `task_complete_button.mp3` |
| `Task Complete/…Mouth, Finger 02…` | `task_complete_mouth.mp3` |
| `Task Complete/…Pull Out, Release, Plop…` | `task_complete_plop.mp3` |
| `Task Complete/…UI Buttons, Bubbly…` | `task_complete_ui.mp3` |
| `Start of New Board _ New Week/…Holy, Event, Chord…` | `new_board.mp3` |
| `Just joined 'Let's Go'/…Bright Chord, Warm 04…` | `lets_go.mp3` |
| `Complete Bingo Card…/…Jingle, Positive…` | `complete_card.mp3` |

After changing `res/raw/`, rebuild: `cd android && ./gradlew clean && cd .. && npm run android`.

## Depends on
- `apps/backend` REST API (runtime).
- Shared `packages/*` via **`file:` deps** (mobile is workspace-excluded): `@healthbingo/domain`
  (`file:../../packages/domain`) and `@healthbingo/utils` (`file:../../packages/utils`).
  `src/utils/date.utils.ts` re-exports the pure day/countdown helpers from `@healthbingo/utils`.
  `src/constants/awards.ts` derives its `AWARDS` array from the package's award maps (adding only the
  mobile-only `icon`/`color`), and `src/constants/config.ts` sources the Apple IAP product IDs from
  the package — both so the mobile app never re-declares domain data that lives in `@healthbingo/domain`.
  Because `file:` deps are copied at install time, **re-run `npm run mobile:install` after changing
  a shared package** (the package's `prepare` step rebuilds its `dist`). See `docs/modules/packages.md`.
