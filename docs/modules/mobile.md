# Module: mobile (`HealthBingo`)

React Native 0.78 (React 19) + TypeScript app. Path: `apps/mobile`.
**Excluded from the npm workspace** — see `docs/decisions/0001-monorepo-structure.md`.

## Responsibilities
The end-user app: sign in, create/join challenges, play the bingo board, log measures, track
progress, chat, receive push notifications, and pay (Stripe + Apple IAP). State in Zustand; data
over REST via `src/services/*` (auth'd through `utils/api-fetch`); realtime chat/unread via Firebase.

## Navigation (`src/navigation`)
`AppNavigator` is the root native-stack; it picks the auth vs app tree off `useAuthStore` and
composes per-flow navigators:
| File | Holds |
|---|---|
| `AppNavigator.tsx` | Root: gates authenticated vs `AuthNavigator`; hosts the create/join/play stacks. |
| `AuthNavigator.tsx` | `SignIn`, `SignUp`, `ForgotPassword`, `VerifyCode`. |
| `DashboardNavigator.tsx` | Bottom tabs: `ChallengesList`, `Profile`. |
| `CreateChallengeNavigator.tsx` | `DefineChallenge` → `ChoosePlan` → `CardSetup` → `InviteParticipants` → `PayChallenge`. |
| `JoinChallengeNavigator.tsx` | `Join`, `InviteCode`, `ScanQRCode`. |
| `PlayChallengeNavigator.tsx` | `Bingo`, `Chat`, `Leaderboard`, `WeighIn`, `Settings`, `ParticipantManagement` (+ Header/Footer). |

## Screens (`src/screens`) — grouped by flow
| Flow | Files | Purpose |
|---|---|---|
| `Welcome/` | `index.tsx` | First-run welcome. |
| `auth/` | `SignIn`, `SignUp`, `ForgotPassword`, `VerifyCode` | Email + social auth, reset, OTP. |
| `dashboard/` | `ChallengesList`, `Profile` | Home list of challenges; profile edit. |
| `create-challenge/` | `DefineChallenge`, `ChoosePlan`, `CardSetup`, `InviteParticipants`, `PayChallenge` | The create wizard (title/category/duration → plan → board cards → invites → pay). Several exceed the 300-line UI budget (known-issues #7). |
| `join-challenge/` | `Join`, `InviteCode`, `ScanQRCode` | Join via code or QR. |
| `play-challenge/` | `Bingo`, `Chat`, `Leaderboard`, `WeighIn`, `Settings`, `ParticipantManagement` | Gameplay: mark the board, chat, standings, weigh-ins, settings, roster. `Chat` (535) + `Leaderboard` (478) are the top split candidates. |

## Services (`src/services`) — REST + device integrations
Backend services return the unwrapped `data` via `utils/api-fetch`.
| File | Exports | Notes |
|---|---|---|
| `auth.service.ts` | `signInService`, `signInWithGoogleService`, `signInWithAppleService`, `signUpService`, `sendVerificationCodeService`, `verifyCodeService` | Pre-auth calls (raw `fetch` + `parseJsonSafe`, not `apiFetch`). |
| `user.service.ts` | `checkDisplayName`, `getProfile`, `updateProfile`, `uploadImage`, `removeImage`, `getImageUrl`, `deleteAccount`, `searchUsers` (+ `UpdateProfileData`, `ChangePasswordData`) | Profile + avatar (multipart upload). |
| `challenge.service.ts` | `getChallengeCategories`, `fetchAllChallenges`, `createChallenge`, `getChallengeByCode`, `joinChallenge`, `rejectChallenge`, `getAllBingoCards`, `updateChallenge`, `finishChallenge`, `upgradeChallengeToPro`, `confirmChallengeUpgrade`, `getLeaderboard` | The main domain surface. |
| `bingocard.service.ts` | `getBingoTasks`, `updateBingoTasks` | Per-week board tasks. |
| `progress.service.ts` | `getProgress`, `updateProgress`, `createProgress` | Player board progress. |
| `measure.service.ts` | `createMeasure`, `getCurrentWeekMeasures`, `getMeasureHistory` | Weigh-ins. |
| `participant.service.ts` | `fetchParticipants`, `inviteParticipants`, `removeParticipant` | Roster. |
| `payment.service.ts` | `confirmPayment`, `getClientSecret`, `verifyApplePayment`, `getPaymentPlans` (+ request/response interfaces) | Stripe + Apple verify. |
| `promo.service.ts` | `validatePromoCode`, `payWithPromoCode` (+ interfaces) | Promo-based free activation. |
| `chat.service.ts` | `getMessages`, `addMessage` | Chat **REST** persistence. |
| `firebase-chat.service.ts` | `subscribeToChallengeMessages`, `subscribeToNewMessages`, `getUnreadMessageCount`, `subscribeToChallengeUpdate` | Chat **realtime** (RTDB subscriptions). **Read-only** — every writer is server-side (`docs/features/chat.md`); a dead `writeMessageNotification` was removed 2026-08-05. Each subscriber takes an optional `onError` and funnels failures through the module-private `handleSubscriptionError` (dev-only `console.warn` + forward); never `console.error`, which red-boxes. All four require a live Firebase session — see `firebase-auth.service.ts`. `subscribeToChallengeMessages` currently has no caller. *(Naming: `chat` vs `firebase-chat` — REST vs realtime; a clearer `-api`/`-realtime` split was noted but not applied.)* |
| `firebase-auth.service.ts` | `fetchFirebaseCustomToken`, `signInToFirebase`, `signOutFromFirebase` | Exchanges the app JWT for a Firebase session so RTDB reads pass the `auth != null` rules. `fetchFirebaseCustomToken` GETs `/api/auth/firebase-token`; `signInToFirebase(userId)` no-ops when `currentUser.uid` already matches (so a warm start skips the round trip, an account switch does not) and otherwise calls `signInWithCustomToken`. Driven by `useFirebaseAuth`. |
| `fcm.service.ts` | `requestNotificationPermission`, `getFCMToken`, `registerFCMToken`, `deleteFCMToken` | FCM token lifecycle. |
| `notification.service.ts` | `requestNotificationPermission`, `displaySystemNotification`, `getInitialNotificationData` | Local/system notification display + cold-start payload. |
| `iap.service.ts` | `initIapConnection`, `endIapConnection`, `purchaseProduct(sku)`, `completePurchase` | Apple In-App Purchase (`react-native-iap`); receipt verified server-side at `POST /api/payment/apple/verify`. |
| `sound.service.ts` | `playTaskCompleteSound`, `playCardCheckSound`, `playNewBoardSound`, `playLetsGoSound`, `playCompleteCardSound`, `preloadSounds`, `releaseSounds` | `react-native-sound` playback; 341 lines (config + playback split candidate). See Sound assets below. |

Apple Sign In uses `src/utils/appleAuth.ts` + `components/auth/AppleSignInButton.tsx`.

## Stores (`src/store`) — Zustand (some `persist`-ed)
| File | Store | Role |
|---|---|---|
| `auth.store.ts` | `useAuthStore` | `token`/`refreshToken`/`user`; `setToken`/`setRefreshToken`/`reset`. **Persisted** — read by `api-fetch` for auth + refresh. |
| `create.store.ts` | `useCreateStore` | The create-challenge wizard form state (title, plan, category, duration, cards, participants). |
| `challenges.store.ts` | `useChallengesStore` | Loaded challenges list. |
| `cards.store.ts` | `useCardsStore` | Bingo-card catalogue cache. |
| `categories.store.ts` | `useCategoriesStore` | Challenge categories cache. |
| `plans.store.ts` | `usePlansStore` | Payment plans cache (with `getPlanById` selector, used by `usePlans`). |
| `lastChallenge.store.ts` | `useLastChallengeStore` | Remembers the last opened challenge (persist). |
| `lastSeen.store.ts` | `useLastSeenStore` | Per-challenge last-seen timestamps → unread counts (persist). |
| `firebaseAuth.store.ts` | `useFirebaseAuthStore` | `isSignedIn` — whether the Firebase custom-token sign-in has landed. **Not persisted** (a Firebase session is not something to restore from disk). Written only by `useFirebaseAuth`; read as a gate by every RTDB subscriber. |
| `hostTutorial.store.ts` | `useHostTutorialStore` | Host onboarding tutorial progress (persist). |
| `welcome.store.ts` | `useWelcomeScreenStore` | First-run welcome seen flag (persist). |

## Hooks (`src/hooks`)
Compose services + stores (barrel `index.ts`). Key ones:
- `useAuth` (266) — sign-in/up flows over `auth.service` + `auth.store`. Every action is a
  `useCallback`, so the `useMemo` on the returned object actually holds a stable identity; the same
  applies to `useUser` (172).
- `useBingoData` (238) / `useBingoProgress` / `useBoardSetup` — load a challenge's board, mark/unmark cells, and drive setup mode.
  `useBoardSetup` takes `refreshDataSilent` (not `refreshData`); `useWhatsNextTutorial` takes no
  `shouldShow` — the calling screen gates on it directly.
- `useMessages` / `useUnreadMessages` — chat (REST + realtime subscribe) and unread badge via `lastSeen.store`.
- `useFirebaseAuth` — mounted in `App.tsx` **ahead of** the other Firebase hooks. Signs in to Firebase
  with a backend-minted custom token while the auth store holds a token + user, signs out otherwise,
  and publishes `firebaseAuth.store.isSignedIn`. Retries a failed sign-in on a 2s/5s/15s backoff, and
  waits on `auth.store.hasHydrated` — Firebase persists its session natively, so running before
  rehydration would sign a restored user out and straight back in.
  `useMessages`, `useUnreadMessages`, and `useChallengeUpdates` all guard on `isSignedIn` **and**
  carry it in their dep array — subscribing before it is true gets the listener permission-denied and
  permanently cancelled. See `docs/features/chat.md` § *Authorizing the mobile RTDB reads*.
- `useLeaderboard`, `usePlans`, `useCards`, `useCategories`, `useUser` — data hooks over the matching service/store.
- `usePromoCode` — promo input state shared by `PayChallenge` and `PaymentModal`: uppercases input,
  auto-validates (400 ms debounce) once the value hits `PROMO_CODE_LENGTH`, clears the valid verdict
  on any edit, and discards stale in-flight responses via a request-id ref. See
  `docs/features/promo-codes.md`.
- `useFCM` / `useNotificationHandler` / `useChallengeUpdates` — push registration, foreground/tap handling, realtime challenge-update subscription.
- `useWhatsNextTutorial` — host tutorial stepper (over `hostTutorial.store`). `useToast` — toast API (see `provider/toast.provider`).

## Types (`src/types`)
Client-side API/UI contract types, one file per domain, re-exported by `index.ts`. As with admin
(known-issue #2) these are **re-declared locally** rather than imported from `@healthbingo/domain`,
and use camelCase client shapes — treat the domain package as the source of truth when they conflict.
| File | Exports | Notes |
|---|---|---|
| `bingo.type.ts` | `BingoCard` | Board card as the app renders it. |
| `challenge.type.ts` | `Challenge` | Challenge shape consumed across the play/create flows. |
| `chat.type.ts` | `ChatSender`, `ChatMessage`, `GetMessagesParams` | Chat message + paginated-fetch params (REST + realtime). |
| `leaderboard.type.ts` | `LeaderboardEntry` | One ranked row. |
| `participant.type.ts` | `Participant` | Roster row. **Not re-exported by `index.ts`** — imported directly from `@/types/participant.type`. |
| `navigation.type.ts` | `RootStackParamList`, `AuthStackParamList`, `DashboardStackParamList`, `CreateChallengeStackParamList`, `JoinChallengeStackParamList`, `ChallengeStackParamList` | React Navigation param lists — one per navigator in `src/navigation`; the typed contract for every `navigate()` call. |
| `toast.type.ts` | `ToastType`, `ToastPosition`, `ToastAction`, `ToastOptions` | Toast API shapes (consumed by `provider/toast.provider` + `useToast`). |
| `user.type.ts` | `User` | Authenticated-user shape held in `auth.store`. |

## Utils (`src/utils`)
| File | Exports | Logic |
|---|---|---|
| `api-fetch.ts` | `apiFetch(url, method, body, multipart?, retryCount?)` | **The authenticated REST client.** Reads the token from `auth.store`; JSON or multipart body; on **401** (once, if a refresh token exists) calls the internal `refreshToken()` (`POST /api/auth/refresh-token` with `Refresh-token` header), stores the new pair, and retries once; on failure `reset()`s auth. Distinguishes `NetworkError` from server errors; unwraps `{data}` via `parseJsonSafe`. |
| `parse-json.ts` | `parseJsonSafe(res)` | Safe JSON parse returning `{data, error}` (tolerates empty/non-JSON bodies). Used by every service. |
| `date.utils.ts` | `getNextOccurrenceOfDay`, `getTimeRemaining`, `getWeekStartDate` | Timezone-aware (`moment-timezone`) date math; also re-exports the pure day/countdown helpers from `@healthbingo/utils`. |
| `firebase.ts` | `getDatabase`, `getRealtimeDatabaseRef(path)`, `getMessagingSafe()` | RTDB + messaging accessors (`getMessagingSafe` returns null when unavailable, e.g. no Play services). |
| `appleAuth.ts` | `requestAppleCredential`, `isAppleCancel(err)` | Sign in with Apple credential request + user-cancel detection. |

## Components (`src/components`) — grouped by domain
- `common/` — shared primitives + modals: `Button`, `Input`, `Label`, `Modal`, `Dropdown`, `Toast`, `Badge`, `Pagination`, `CountdownTimer`, `ProfileIcon`, `PromoCodeField` (promo input + tri-state validate button, paired with `usePromoCode`), `LoadingCard`, `BingoBoard`, `BingoCard` (389), `HostTutorialOverlay`, and confirmation/celebration/welcome modals.
- `auth/` — `AuthLogo`, `GoogleSignInButton`, `AppleSignInButton`.
- `challenge/` — create-wizard field controls: `TitleInput`, `CategorySelector`, `DurationSelector`, `StartingDaySelector`, `BoardLayout`.
  - **`StartingDaySelector.startImmediately` is optional and self-deriving.** When omitted it computes
    `startingDayOfWeek === null || startingDayOfWeek === <today in DEFAULT_TIMEZONE>` — the same rule
    `create.store.ts` uses when it sets the flag. The create wizard still passes the store value
    explicitly; the **edit** flow (`play-challenge/EditChallengeForm`) passes nothing, because its
    `formData` has no such field. Before 2026-08-05 the prop was required and edit simply did not pass
    it, so it read `undefined` — the "Start Immediately" button could never render selected and a
    challenge starting today displayed as scheduled. Do not make it required again without giving the
    edit form a real value to supply.
- `create-challenge/` — `Header`, `Footer`, `PriceCard`.
- `dashboard/` — `DashboardHeader`, `ChallengeCard`, `EmptyChallenges`, `ProfileInput`, `CountrySelector`, `TimezoneSelector`.
- `play-challenge/` — gameplay UI: `Header`, `Footer`, `Sidebar` (421), `EditChallengeForm`, `PlanSelector`, `ChallengeField`, `ChallengeDetailsView`, `WeekTabBar`, `BadgesPointsSection`, `LeaderboardCard`, `ParticipantCard`/`ParticipantDetailModal`, `InviteModal`, `PaymentModal`, `UpgradeToProModal`, `AddCustomCardModal`, weight views (`WeightInput`/`WeightInputCard`/`WeightChart`/`WeightHistory`), `BoardReadyBanner`, `SetupModeActions`, `PlanButton`, and a `DurationSelector` **duplicate** of the `challenge/` one (diverged contract + styling — known-issues #8).

## Native config
- Android: `android/` (Gradle; `google-services.json` committed — see *What is and isn't committed*).
- iOS: `ios/` (`Podfile`, `GoogleService-Info.plist`, sound assets, `.xcworkspace`).

### What is and isn't committed (signing + Firebase config)
- **No release keystore is in the repo, and none ever has been** (verified 2026-08-05 across all
  history). `.gitignore` ignores `*.keystore` in both the root and `apps/mobile`, with a single
  `!debug.keystore` exception.
- **`android/app/debug.keystore` is committed deliberately and is not sensitive.** It is the standard
  Android debug keystore — password `android`, alias `androiddebugkey`, hardcoded in
  `build.gradle`'s `signingConfigs.debug`. It signs local debug builds only and cannot sign anything
  distributable.
- **Release signing is secrets-only.** The `android` Fastlane lane decodes `ANDROID_KEYSTORE_BASE64`
  to `android/app/upload-keystore.jks`, passes it plus `ANDROID_KEYSTORE_PASSWORD` /
  `ANDROID_KEY_ALIAS` / `ANDROID_KEY_PASSWORD` as gradle properties, and **deletes the file in an
  `ensure` block** so it never survives the run. See `docs/deployment.md`.
- **`google-services.json` / `GoogleService-Info.plist` are not secrets.** They carry a Firebase
  *client* API key restricted by package name + signing-certificate SHA-1; Google documents
  committing them as expected. Firebase safety comes from Security Rules, not from hiding these
  files. The genuinely sensitive artefact was the *service-account* key, resolved 2026-08-04 by
  deleting the `health-bingo-a4f88` project — the backend now assembles that credential from env
  vars and reads no key file.
- **Known local-build snag:** `android/gradle.properties` sets
  `MYAPP_UPLOAD_STORE_FILE=healthbingo-release.keystore`, which is gitignored and absent. CI is
  unaffected (Fastlane overrides the property with the decoded path), but a local `assembleRelease`
  fails looking for it unless you supply your own keystore.
- **Environments (dev/stage/prod):** `env/<env>/` holds each env's `google-services.json`,
  `GoogleService-Info.plist`, and `app.json` (JS values: `apiBaseUrl`, `stripePublishableKey`,
  `googleWebClientId`, `googleIosClientId`). `scripts/set-env.mjs <env>` copies the Firebase files
  into the active build locations (in place — no Xcode/Gradle change) and regenerates
  `src/config/env.generated.ts`, from which `src/config/config.ts` re-exports `API_BASE_URL`,
  `STRIPE_PUBLISHABLE_KEY`, `GOOGLE_WEB_CLIENT_ID`, `GOOGLE_IOS_CLIENT_ID`, `APP_ENV` (via the
  `src/config/` barrel; consumers import config symbols from `../config`). Committed
  default is **dev**; `npm run env:{dev,stage,prod}` switch it; Fastlane runs it per lane
  (`beta`→stage, `release`→prod). See `docs/features/mobile-environments.md`.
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
All three run scripts run `node scripts/set-env.mjs dev` first, so a local build is always **dev** —
see `docs/features/mobile-environments.md` for the escape hatch to run stage/prod locally.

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
  mobile-only `icon`/`color`), and `src/config/config.ts` sources the Apple IAP product IDs from
  the package — both so the mobile app never re-declares domain data that lives in `@healthbingo/domain`.
  Because `file:` deps are copied at install time, **re-run `npm run mobile:install` after changing
  a shared package** (the package's `prepare` step rebuilds its `dist`). See `docs/modules/packages.md`.
