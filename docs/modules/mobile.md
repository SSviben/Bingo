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
| `AppNavigator.tsx` | Root: gates authenticated vs `AuthNavigator`; hosts the create/join/play stacks. An effect resets to `Auth` when the session ends (e.g. a rejected token refresh). It compares the **root** route (`getRootState()`), not `getCurrentRoute()` — that returns the focused leaf screen, which is never `Auth`, so the reset would fire again after a logout that already reset. |
| `navigationRef.ts` | `navigationRef` (the container ref) and `resetToRoot(name, params?)`. **Leaving a flow goes through `resetToRoot`, never `navigate`**: with this router version `navigate` to a root screen pushes a new copy, so the flow just left stays mounted underneath — back-swipe returned to a paid PayChallenge or to authenticated screens after logout, and old PlayChallenge stacks kept their chat listeners. `resetToRoot` replaces the whole root stack. It is used after sign-in/verification (→ Dashboard), on logout and account deletion (→ Auth), when the create or join flow finishes or is cancelled, and when PlayChallenge returns to the Dashboard. Opening a flow *from* the Dashboard (PlayChallenge, CreateChallenge) still uses `navigate`, so back returns to the Dashboard. |
| `AuthNavigator.tsx` | `SignIn`, `SignUp`, `ForgotPassword`, `VerifyCode`. |
| `DashboardNavigator.tsx` | Bottom tabs: `ChallengesList`, `Profile`. |
| `CreateChallengeNavigator.tsx` | `ChoosePlan` → `DefineChallenge` → `CardSetup` → `InviteParticipants` → `PayChallenge`. |
| `JoinChallengeNavigator.tsx` | `Join`, `InviteCode`, `ScanQRCode`. |
| `PlayChallengeNavigator.tsx` | `Bingo`, `Chat`, `Leaderboard`, `WeighIn`, `Settings`, `ParticipantManagement` (+ Header/Footer). |

`LayoutWrapper` (in `PlayChallengeNavigator.tsx`) wraps each play-challenge screen as
`Header · screen · Footer`, and owns the refs the "what's next" tutorial points at — the two footer
tab icons plus `weekTabBarRef`, which it passes down to `BingoScreen`. **It also renders
`HostTutorialOverlay`**, because an overlay can only spotlight targets inside its own layout box:
mounted inside `BingoScreen` it could not reach the Header or Footer, so the two footer steps drew no
spotlight and their tooltips were clamped into the content area. The overlay is gated on
`props.route.name === BINGO` so only the Bingo tab's wrapper instance shows it. `BingoScreen` keeps
the *trigger* (`shouldShowTutorial()` + focused + organizer) and raises it through
`hostTutorial.store`'s `whatsNextTutorialVisible`, since the state now crosses a component boundary.

## Screens (`src/screens`) — grouped by flow
| Flow | Files | Purpose |
|---|---|---|
| `Welcome/` | `index.tsx` | First-run welcome — single static all-white slide (logo, tick mark, "Get Started"), no carousel. See `docs/features/welcome-screen.md`. |
| `auth/` | `SignIn`, `SignUp`, `ForgotPassword`, `VerifyCode` | Email + social auth, reset, OTP. |
| `dashboard/` | `ChallengesList`, `Profile` | Home list of challenges (`docs/features/challenge-list.md`); profile `setup`/`view`/`edit` modes (`setup` when display name, country or timezone is missing — true for every new account). "Delete Account" (and, iOS only, "Restore Purchases" above it) render in every mode but `edit`; see `docs/features/user-auth.md` § *Account deletion* and `docs/features/challenge-payments.md` § *Restore purchases*. |
| `create-challenge/` | `ChoosePlan`, `DefineChallenge`, `CardSetup`, `InviteParticipants`, `PayChallenge` | The create wizard (plan → category/title/duration → board cards → invites → pay). Several exceed the 300-line UI budget (known-issues #7). |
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
| `payment.service.ts` | `confirmPayment`, `getClientSecret(challengeId)`, `verifyApplePayment`, `getPaymentPlans`, `getPricing`, `activateComplimentary` (+ request/response interfaces) | Stripe + Apple verify + the caller's tier pricing. See `docs/features/pricing-tiers.md`. |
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
| `auth.store.ts` | `useAuthStore` | `token`/`refreshToken`/`user` (`AuthUser`, incl. `marketingConsent` — only `getProfile` and `useUser.saveProfile` fill it, the sign-in responses do not); `setToken`/`setRefreshToken`/`reset`. **Persisted** — read by `api-fetch` for auth + refresh. |
| `create.store.ts` | `useCreateStore` | The create-challenge wizard form state (title, plan, category, duration, cards, participants). |
| `challenges.store.ts` | `useChallengesStore` | Loaded challenges list. |
| `cards.store.ts` | `useCardsStore` | Bingo-card catalogue cache. |
| `categories.store.ts` | `useCategoriesStore` | Challenge categories cache. |
| `plans.store.ts` | `usePlansStore` | Payment plans cache (with `getPlanById` selector, used by `usePlans`). |
| `lastChallenge.store.ts` | `useLastChallengeStore` | Remembers the last opened challenge (persist). |
| `lastSeen.store.ts` | `useLastSeenStore` | Per-challenge last-seen timestamps → unread counts (persist). |
| `firebaseAuth.store.ts` | `useFirebaseAuthStore` | `isSignedIn` — whether the Firebase custom-token sign-in has landed. **Not persisted** (a Firebase session is not something to restore from disk). Written only by `useFirebaseAuth`; read as a gate by every RTDB subscriber. |
| `hostTutorial.store.ts` | `useHostTutorialStore` | Host onboarding tutorial progress. Only the two `completed*` flags persist; `whatsNextTutorialVisible` is in-memory and exists so `BingoScreen` can trigger a tutorial that `LayoutWrapper` renders. |
| `welcome.store.ts` | `useWelcomeScreenStore` | First-run welcome seen flag (persist). |

## Hooks (`src/hooks`)
Compose services + stores (barrel `index.ts`). Key ones:
- `useAuth` (266) — sign-in/up flows over `auth.service` + `auth.store`. Every action is a
  `useCallback`, so the `useMemo` on the returned object actually holds a stable identity; the same
  applies to `useUser` (190), which also holds the `marketingConsent` draft for the Profile screen
  (`features/user-auth.md` § *Marketing consent*).
- `useBingoData` (221) / `useBingoProgress` / `useBoardSetup` — load a challenge's board, mark/unmark cells, and drive setup mode.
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
- `usePricing(enabled)` / `usePlanPrice(planId, catalogPrice, enabled)` / `useUpgradePrice(enabled)` —
  the caller's pricing tier from `GET /api/payment/pricing` and the price label to render for a plan
  or the upgrade (StoreKit's on iOS, the server's price and currency on Android, nothing for complimentary).
  See `docs/features/pricing-tiers.md` § *Mobile*.
- `useNotificationHandler` / `useFCM` — FCM listeners. Their setup is async, so each keeps a
  `cancelled` flag set by the effect cleanup and does not subscribe once it is set; otherwise a
  listener registered after the cleanup ran would never be removed. A notification that launched the
  app is only consumed once `activeChallenges` has loaded, because reading it clears it natively and
  navigating to a challenge the store does not hold yet opens an empty Chat.
- `useRestorePurchases()` — iOS "Restore Purchases": re-verifies unfinished StoreKit transactions
  against the one challenge each can belong to, then re-syncs challenges. See
  `docs/features/challenge-payments.md` § *Restore purchases*.
- `useApplePrices(skus)` — StoreKit `localizedPrice` per sku (iOS only, empty on Android) so the
  in-app price matches Apple's purchase sheet instead of the server's price list. See
  `docs/features/challenge-payments.md` § *Displayed price on iOS uses Apple's StoreKit price*.
- `useFCM` / `useNotificationHandler` / `useChallengeUpdates` — push registration, foreground/tap handling, realtime challenge-update subscription.
- `useWhatsNextTutorial` / `useCardSetupTutorial` — the two host-tutorial steppers (both over
  `hostTutorial.store`). Each owns its step list, step index and handlers, so the caller only wires
  refs to `HostTutorialOverlay`, and both return the same `dismiss` for Skip and "Got it" since both
  mark the tutorial completed. They differ in where visibility lives: `useCardSetupTutorial` holds it
  locally and owns the 500 ms delayed auto-show (gated on store hydration + a `ready` flag for "cards
  loaded"), because screen and overlay are the same component; `useWhatsNextTutorial` reads it from
  the store and resets its step index when it flips on, because the trigger (`BingoScreen`) and the
  renderer (`LayoutWrapper`) are different components. Steps are built with `utils/measure-target`.
  `useToast` — toast API (see `provider/toast.provider`).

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
| `api-fetch.ts` | `apiFetch(url, method, body, multipart?, retryCount?)` | **The authenticated REST client.** Reads the token from `auth.store`; sends `X-Local-Currency: 1` so the server prices in the user's currency (`docs/features/pricing-tiers.md` § *Currency*); JSON or multipart body; on **401** (once, if a refresh token exists) calls the internal `refreshToken()` (`POST /api/auth/refresh-token` with `Refresh-token` header), stores the new pair, and retries once; on failure `reset()`s auth. Distinguishes `NetworkError` from server errors; unwraps `{data}` via `parseJsonSafe`. |
| `parse-json.ts` | `parseJsonSafe(res)` | Safe JSON parse returning `{data, error}` (tolerates empty/non-JSON bodies). Used by every service. |
| `date.utils.ts` | `getNextOccurrenceOfDay`, `getTimeRemaining`, `getWeekStartDate` | Timezone-aware (`moment-timezone`) date math; also re-exports the pure day/countdown helpers from `@healthbingo/utils`. |
| `firebase.ts` | `getDatabase`, `getRealtimeDatabaseRef(path)`, `getMessagingSafe()` | RTDB + messaging accessors (`getMessagingSafe` returns null when unavailable, e.g. no Play services). |
| `setup-cards.ts` | `toSetupCards(catalogue, cardIds?)`, `addSetupCard(cards, newCard)`, `isUnsavedCustomCard(card)`, `setupBoardKey(cards)` | The working set of the two task-selection screens (Card Setup, play-screen setup mode). `toSetupCards` turns the card catalogue into one tile per task name with summed counts; `addSetupCard` merges a new custom task into a same-name tile; `isUnsavedCustomCard` separates tiles that must be created from ones sent by id; `setupBoardKey` is an order-independent `id:count` key used to decide whether *Save Tasks* shows. Logic in `features/bingo-board.md` § *One tile per task* and § *Setup buttons*. |
| `appleAuth.ts` | `requestAppleCredential`, `isAppleCancel(err)` | Sign in with Apple credential request + user-cancel detection. |
| `measure-target.ts` | `measureRefTarget(ref)` | Adapts a ref to the `measureTarget` shape `HostTutorialOverlay` expects. **It must use `measureInWindow`, not `measure`** — the overlay locates its own root with `measureInWindow` and subtracts the two, and RN's two APIs do not share an origin (`measure`'s `pageX/pageY` are relative to the React root view, `measureInWindow`'s to the window). Mixing them left a constant vertical offset that put the spotlight a card-row below its target. Same API on both sides means the difference cancels whatever the origin is. Takes a structural `Measurable` so both `View` and `TouchableOpacity` refs fit; an undefined ref is a no-op (the overlay's 400 ms timeout then applies). |
| `tooltip-position.ts` | `resolveTooltipPosition`, `TOOLTIP_EDGE_PADDING`, `TOOLTIP_TARGET_GAP` (+ `TooltipPlacement`/`TooltipRect`/`TooltipSize`/`TooltipInsets`) | Pure placement math for `HostTutorialOverlay` — no React, no RN imports, so it is unit-checkable. Given the target rect, tooltip size, screen size and safe-area insets it returns `{x, y, placement}`: it tries the requested side, **flips** to the opposite side when that side has no room, falls back to `bottom`/`top` when neither horizontal side fits, and finally **clamps both axes** into the inset-aware safe box (`inset + padding` … `screen − inset − padding − size`). A `null` target (measurement never arrived) centres the tooltip. Clamping is `min > max ? min : …` so a tooltip taller than the safe box pins to the top edge instead of inverting. |

## Components (`src/components`) — grouped by domain
- `common/` — shared primitives + modals: `Button`, `Input`, `Label`, `Modal`, `Dropdown`, `Toast`, `Badge`, `Pagination`, `CountdownTimer`, `ProfileIcon`, `LoadingCard`, `BingoBoard`, `BingoCard` (389), `HostTutorialOverlay`, and confirmation/celebration/welcome modals.
  - **`HostTutorialOverlay` — organizer coach-marks.** Dimmed backdrop, rounded-rect spotlight around
    the step's target, and `TutorialTooltipCard` — the 280-wide card (title, description, Skip /
    Next-or-"Got it") which owns `TUTORIAL_TOOLTIP_WIDTH` and reports its own height via the
    `onLayout` the overlay passes down. Steps come from the caller, each supplying
    `measureTarget(callback)` and an optional `tooltipPosition`: `useCardSetupTutorial` (four) and
    `useWhatsNextTutorial` (three).
  - **It is an in-window overlay, not a `Modal` — deliberately.** Targets are located with
    `View.measure()`, whose `pageX/pageY` are relative to the **app window**; a RN `Modal` is a
    separate window, so on Android its contents are offset from those coordinates by the status-bar
    height (the app window is edge-to-edge under `targetSdkVersion` 35 and above, the modal window is not), and
    the offset flips sign on pre-Android-15 devices. Both the misplaced spotlight and the tooltip
    clipped off the bottom edge traced back to that. The overlay is now an `absoluteFillObject` view
    in the same tree as its targets, so there is one coordinate space.
  - **The overlay's own box is the ground truth, not the window.** `AppNavigator` gives every screen
    `contentStyle: {paddingTop: insets.top, paddingBottom: insets.bottom}`, and an absolutely
    positioned child is laid out against its parent's **padding box** — so the overlay is shorter than
    the window, and clamping against `useWindowDimensions()` let the tooltip overshoot the box and get
    clipped. `measureInWindow` on the overlay root yields `frame`; targets are converted into that
    local space (`target − frame.origin`) and clamped against `frame`'s size — and because both sides
    of that subtraction use `measureInWindow` (see `utils/measure-target`), the origin cancels rather
    than having to be reasoned about. Safe-area insets are
    applied only as the *overlap* between the system bars and the box — e.g.
    `max(0, frame.y + frame.height − (window.height − insets.bottom))` — which is 0 while the
    navigator already pads, and becomes the real inset automatically if that padding ever goes away.
    No inset is ever counted twice, and nothing depends on the window and the overlay agreeing.
    Two consequences of leaving `Modal` behind, both handled: it needs `elevation: 30` (plus
    `zIndex`) because **Android paints by elevation, not document order**, and `BingoCard` sits at
    `elevation: 12`; and the hardware back button is caught with a `BackHandler` subscription (routed
    to `onSkip`) instead of `onRequestClose`.
  - **Positioning.** Window size from `useWindowDimensions` (not a `Dimensions.get` snapshot, so
    rotation re-lays-out) and insets from `useSafeAreaInsets` feed `resolveTooltipPosition`
    (`utils/tooltip-position.ts`), which owns the flip/clamp maths. The tooltip's own height comes
    from **`onLayout`**, never `View.measure()` — `measure()` on a view inside a `Modal` returns zeros
    on some Android devices, and a zero height put the card's top at the screen bottom, rendering it
    half off-screen. Until a height is known the card is laid out but held at `opacity: 0` with
    `pointerEvents="none"`, so no frame is painted at the wrong position.
  - **Target measurement.** A step effect (keyed on `visible` + `currentStep` + window size, reading
    the step through a ref because callers rebuild the step array every render) clears the previous
    target, calls `measureTarget`, and ignores zero-sized results. If nothing arrives within 400 ms
    the tooltip falls back to screen-centre with no spotlight, instead of the old behaviour of
    rendering nothing at all. Every view a step measures must set **`collapsable={false}`**
    (`BingoBoard`'s container, progress section and first card; `CardSetup`'s reset wrapper;
    `WeekTabBar`'s root) — Android collapses layout-only views out of the native tree, and
    `measure()` on one never calls back.
  - **Mount it where every target of every step is inside its box.** The overlay can only dim and
    spotlight what it covers, so it belongs at the common ancestor of the whole step list — see
    `LayoutWrapper` under *Navigation* for the play-challenge case.
- `auth/` — `AuthLogo`, `GoogleSignInButton`, `AppleSignInButton`, `ConsentCheckbox` (the checkbox row used twice on `SignUp` and once on `Profile` — see `features/user-auth.md` § *Marketing consent*).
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
- `dashboard/` — `DashboardHeader`, `ChallengeCard` (status pill, Hosting/Playing chip — see `docs/features/challenge-list.md`), `EmptyChallenges`, `ProfileInput`, `MarketingConsentField` (Profile's consent row: read-only status in `view`, `ConsentCheckbox` otherwise), `CountrySelector`, `TimezoneSelector`.
- `play-challenge/` — gameplay UI: `Header`, `Footer`, `Sidebar` (421), `EditChallengeForm`, `PlanSelector`, `ChallengeField`, `ChallengeDetailsView`, `WeekTabBar`, `BadgesPointsSection`, `LeaderboardCard`, `ParticipantCard`/`ParticipantDetailModal`, `InviteModal`, `PaymentModal`, `UpgradeToProModal`, `AddCustomCardModal`, weight views (`WeightInput`/`WeightInputCard`/`WeightChart`/`WeightHistory`), `BoardReadyBanner`, `SetupModeActions`, `PlanButton`, and a `DurationSelector` **duplicate** of the `challenge/` one (diverged contract + styling — known-issues #8).

## Native config
- Android: `android/` (Gradle; `google-services.json` committed — see *What is and isn't committed*).
- iOS: `ios/` (`Podfile`, `GoogleService-Info.plist`, sound assets, `.xcworkspace`).

### Android SDK levels and the predictive-back opt-out
`android/build.gradle` sets `compileSdkVersion = 36` and `targetSdkVersion = 36` (`minSdkVersion = 24`,
`buildToolsVersion = "35.0.0"`). The target is dictated by Google Play, which only accepts app updates
at its current target API level (36 since 2026-08-31) — see `docs/deployment.md`. Raise both values
together when Play raises the bar; the AGP that React Native 0.78 pins prints a "compileSdk 36 not
tested" warning that is harmless.

`android/app/src/main/AndroidManifest.xml` sets `android:enableOnBackInvokedCallback="false"` on
`<application>`. Targeting 36 turns predictive back on by default, under which Android stops calling
`Activity.onBackPressed()` — the hook React Native 0.78 uses to feed `BackHandler` and therefore
React Navigation's hardware-back handling. The attribute keeps the pre-36 back behaviour. Remove it
only after upgrading to a React Native version with predictive-back support (0.81+).

### Appearance is pinned to light on both platforms
The JS layer has no dark palette — `src/theme/colors.ts` is a single light set and screens hardcode
white surfaces — so a device in dark mode must not be allowed to re-resolve native defaults.

- **Android** (`android/app/src/main/res/values/styles.xml`): `AppTheme` inherits
  `Theme.AppCompat.Light.NoActionBar`. Under the previous `…DayNight…` parent, a phone in dark mode
  resolved the platform text colour to white, so every `TextInput` that did not set its own `color`
  drew white text on the app's white background — typing worked, the text was simply invisible
  (reported on the Profile *Display Name* field). `Theme.AppCompat.Light.NoActionBar` also affects
  native `Alert.alert` dialogs, the caret, and selection handles, which had the same problem.
- `android:forceDarkAllowed=false` is set in the same style. It matters **because** the theme is now
  a light one: force-dark applies only to light themes, and without the opt-out Android would be
  free to auto-invert the very views the theme change just fixed. Requires API 29+; ignored below.
- **iOS** (`ios/HealthBingo/Info.plist`): `UIUserInterfaceStyle` = `Light`, for the identical reason
  — an unstyled `UITextField` resolves to the dynamic label colour, which is white in dark mode.

Removing either pin requires a real dark palette first. Even with them in place, components still
set their own colours explicitly (`conventions.md` § `apps/mobile`); the pins are defence in depth.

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
  `src/config/env.generated.ts`, from which `src/config/index.ts` re-exports `API_BASE_URL`,
  `STRIPE_PUBLISHABLE_KEY`, `GOOGLE_WEB_CLIENT_ID`, `GOOGLE_IOS_CLIENT_ID`, `APP_ENV` (it is the
  `src/config/` barrel itself; consumers import config symbols from `../config`). Committed
  default is **dev**; `npm run env:{dev,stage,prod}` switch it; Fastlane runs it per lane
  (`beta`→stage, `release`→prod). See `docs/features/mobile-environments.md`.
- `metro.config.js`, `babel.config.js`, `react-native.config.js`, `app.json`, `Gemfile`.
- Native libs: `@react-native-firebase/*`, Google & Apple sign-in, Stripe, `react-native-iap`
  (iOS only — see below), image-picker, `react-native-sound` (pinned `0.11.2`), vector-icons.
- **`react-native-iap` is linked on iOS only.** `react-native.config.js` sets
  `dependencies['react-native-iap'].platforms.android = null`, so autolinking omits `RNIapPackage`
  from the generated `PackageList.java` and the library's Android Gradle project — and with it
  `com.android.billingclient:billing-ktx` — never enters the Android build. Android pays via Stripe
  and never calls the module; see `docs/features/challenge-payments.md` for the Play-policy reason
  and the constraint this places on `src/services/iap.service.ts`.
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
  mobile-only `icon`/`color`), and `src/config/index.ts` sources the Apple IAP product IDs from
  the package — both so the mobile app never re-declares domain data that lives in `@healthbingo/domain`.
  Because `file:` deps are copied at install time, **re-run `npm run mobile:install` after changing
  a shared package** (the package's `prepare` step rebuilds its `dist`). See `docs/modules/packages.md`.
