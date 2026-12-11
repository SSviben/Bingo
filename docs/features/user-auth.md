# Feature: User authentication

Account sign-up/sign-in for the mobile app, plus admin sign-in for the dashboard. Supports
**email/password** (with email verification), **Google**, and **Apple** sign-in, and JWT access +
refresh tokens. Password reset and account activation share a 6-digit email code flow.

## Endpoints (`routes/auth.route.ts`, mounted at `/api/auth`)
| Method + path | Controller | Auth |
|---|---|---|
| `POST /signup` | `signup` | public |
| `POST /signin` | `signin` | public |
| `POST /google` | `signinWithGoogle` | public |
| `POST /apple` | `signinWithApple` | public |
| `POST /send-verification-code` | `resendVerificationCode` | public |
| `POST /verify-code` | `verifyCode` | public |
| `POST /refresh-token` | `refreshToken` | `validateRefreshToken` middleware |

All bodies are Joi-validated (`schemas/auth.schema.ts`).

## Tokens (`utils/jwt.ts`)
- **Access token** — payload `{ id }`, secret `JWT_SECRET`, expiry `JWT_EXPIRES_IN` (default `24h`).
- **Refresh token** — payload `{ id }`, secret `REFRESH_TOKEN_SECRET`, expiry `REFRESH_TOKEN_EXPIRES_IN`
  (default `7d`).
- `middleware/auth.ts`: `authMiddleware` verifies the Bearer access token and loads the full user onto
  `req.user`; `validateRefreshToken` validates the refresh token for the refresh endpoint. Refresh is
  **stateless** — `refreshToken` simply re-issues a new pair for `req.user.id` (old tokens are not
  tracked/revoked).

## Email/password flow
- **`signup`:** rejects a duplicate email (409); creates the user **unactivated** (`activated:false`)
  with `auth_provider: EMAIL` (the password is hashed by the `User` model create hook); generates a
  verification code and emails it; returns the user **without tokens** (the client must verify first).
- **`signin`:** looks up by email + role; `bcrypt.compare` the password (401 on mismatch, 404 if no
  user). **If not activated**, it regenerates + emails a code and returns `{ user }` with the message
  `"User not activated"` **and no tokens** (the app routes to the verify screen). If activated, returns
  `{ user, token, refreshToken }`. Admin login is the same endpoint with `role: 'admin'`.
- The mobile `useAuth.signIn` returns `false` when `!activated` or tokens are null so the UI can send
  the user to `VerifyCode`.

## Marketing consent
Promotional email needs recorded opt-in consent (Australian Spam Act), so registering never implies it.
- **Registration screen** (`screens/auth/SignUp.tsx`) shows two `ConsentCheckbox` rows
  (`components/auth/ConsentCheckbox.tsx` — a tappable row with a 20pt box, `checked` / `onToggle`
  props and the label as children; exposes `accessibilityRole="checkbox"`):
  1. *I agree to the Terms of Service and Privacy Policy* — required (`agreeTerms` is part of
     `isFormValid`). The two names are nested `Text` links that open `TERMS_URL` / `PRIVACY_URL`
     (`config/index.ts`, the `www.healthbingo.com.au` pages) with `Linking.openURL`; tapping a link
     does not toggle the box, tapping anywhere else on the row does.
  2. *Count me in! Send me fresh challenge ideas and exclusive offers.* — optional, `marketingConsent`
     state, **unticked by default**, not part of `isFormValid`.
     The wording is `MARKETING_CONSENT_LABEL` (`config/index.ts`), shared with the Profile screen.
- **Request.** `marketingConsent` travels `SignUp` → `useAuth.signUp` → `signUpService` as the fifth
  argument and is sent as `marketing_consent`. The Joi schema accepts it as an optional boolean.
- **Storage at sign-up.** `signup` writes `marketing_consent = (value === true)` and, only when true,
  `marketing_consent_at = new Date()` (otherwise `NULL`). An app build that predates the checkbox
  sends nothing and is recorded as no consent.
- **Google / Apple accounts** are created by `findOrCreateUser` with the column default (`false`) and
  never see the registration form. They are asked on the **Profile screen** instead: every new
  account has no country or timezone, so `DashboardNavigator` opens `Profile` in `setup` mode first,
  and that screen carries the same unticked checkbox. Email sign-ups pass through the same screen
  and see the box in the state they chose at registration.
- **Opting in later / withdrawing.** `screens/dashboard/Profile.tsx` renders
  `components/dashboard/MarketingConsentField.tsx` under the timezone: in `view` mode a read-only
  row *Ideas & offers by email — Subscribed / Not subscribed*; in `setup` and `edit` modes the
  `ConsentCheckbox`. The value is `useUser().marketingConsent`, seeded from
  `auth.store.user.marketingConsent` (filled by `getProfile`, which the navigator refreshes on
  mount). `saveProfile` adds `marketing_consent` to the `PATCH /api/user/profile` body **only when
  the box differs from the stored value**, so saving a name never touches consent and a store that
  has not refreshed yet cannot withdraw someone by accident. Cancel in `edit` mode puts the box back
  to the stored value.
- **Backend on profile save.** `updateProfile` (`controllers/user.controller.ts`) takes
  `marketing_consent` out of the body and writes it, with `marketing_consent_at = new Date()`, only
  when it is a boolean that differs from `req.user.marketing_consent`. So `marketing_consent_at` is
  the date of the **latest change**: the opt-in date while consent is `true`, the withdrawal date
  when it is `false` with a date, and `NULL` for someone who has never opted in.
- **Privacy.** Both fields are in `PRIVATE_USER_FIELDS`, so they never appear on another user embedded
  in a challenge, chat or leaderboard response. They are returned only to the account itself
  (`GET` / `PATCH /api/user/profile`) and to admins.
- **Admin Dashboard** (`apps/admin/src/pages/UserManagement.tsx`). A sortable **Marketing** column
  shows *Opted in*, *Withdrawn* (false with a date) or *No*, with the date of the latest change. A
  select next to the search box filters *All users / Marketing: opted in / Marketing: not opted in*
  (`userStore.consentFilter` → `marketing_consent` query on `GET /api/user`). **Download email list**
  calls `GET /api/user/export` with the current search and consent filter and saves
  `healthbingo-emails-<date>.csv` (Email, First name, Last name, Marketing consent, Consent updated,
  Email verified). Filter *opted in* gives the promotional list; *All users* gives everyone for
  service messages. The export is **every matching row, not the visible page**, and always
  `role = user` — admin accounts are never in it. Unverified accounts are included and marked in the
  last column.
- **Admin opt-out.** For a user who asks to be unsubscribed outside the app. The Marketing cell
  (`components/MarketingConsentCell.tsx` — badge, date, and an **Opt out** button only while the
  user is opted in) calls `handleOptOut`, which asks for confirmation naming the email, then
  `useUsers.optOutOfMarketing(id)` → `userService.optOutOfMarketing` →
  `POST /api/user/:id/marketing-opt-out`, and refetches the list whether or not the call succeeded
  (a failure shows in the page's error banner). Backend: `optOutUserOfMarketing`
  (`controllers/userConsent.controller.ts`) calls `withdrawMarketingConsent(id)`
  (`database.service/user.service.ts`), a single `UPDATE … WHERE id = ? AND marketing_consent = true`
  that sets `marketing_consent = false` and `marketing_consent_at = now` and returns that date, or
  `null` when no row matched — answered as 409, which covers an unknown id, a user who never opted
  in and one already withdrawn, so an existing withdrawal date is never overwritten.
  - **One-way by construction.** The endpoint takes no body and can only write `false`; no admin
    route can set consent to `true`. Only the user can opt back in, from Profile.
  - **The withdrawal date is `marketing_consent_at`.** Who withdrew it (the user or an admin) is
    not stored.
  - **In the app.** The user's Profile shows *Not subscribed* once `getProfile` next runs. A stale
    cached "subscribed" cannot undo the opt-out: `saveProfile` sends `marketing_consent` only when
    the box differs from the cached value.
- **Not built.** No marketing email is sent by the product, so there is no unsubscribe link; a
  withdrawal made outside the app (a reply, an unsubscribe in a mailing tool) has to be mirrored by
  an admin opt-out or by the user in Profile, or it will reappear in the next export.

## Verification codes (`services/database.service/verificationCode.service.ts`)
- `generateVerificationCode(email, type, userId?)` — 6-digit code (`CODE_LENGTH`), **15-minute** expiry
  (`EXPIRATION_MINUTES`). Only **one active code** per `(email, type, user_id)`: any existing row is
  destroyed before inserting the new one.
- `verifyCode(code, type, email)` — returns `false` if no matching **unused** row or if expired;
  otherwise marks it `used` and returns `true`.
- Types: `ACCOUNT_ACTIVATION` (post-signup / unactivated signin) and `PASSWORD_RESET`.
- **`verify-code` controller** (`verifyCode`): looks up the user (404 if missing), then **enforces the
  `if (!isVerified)` guard before any mutation** — an invalid/expired code returns `400 "Invalid code"`
  and makes **no** change to the account. Only on a valid code does it either set a new bcrypt-hashed
  password (`PASSWORD_RESET` + `password`) or activate the account, then returns `{ token, refreshToken,
  user }`.

## Social sign-in
- **Google (`signinWithGoogle`)** — `services/googleAuth.service.verifyGoogleToken` verifies the
  `idToken` via `google-auth-library` with `audience = GOOGLE_CLIENT_ID` (maps expired/invalid-signature
  /invalid-audience to friendly errors). Then `findOrCreateUser` (email + `Role.USER`) with
  `auth_provider: GOOGLE`, `activated: true`, a generated unique display name, and the Google avatar;
  issues tokens.
- **Apple (`signinWithApple`)** — `services/appleAuth.service.verifyAppleToken` verifies the
  `identityToken` against Apple's JWKS with **`audience = [APPLE_CLIENT_ID (bundle id), APPLE_SERVICE_ID]`**
  so **one endpoint serves both iOS (native, aud=bundle id) and Android/web (aud=Services ID)**. Email
  comes from the token claim or the request body (Apple only returns name/email on the **first**
  authorization); `findOrCreateUser` with `auth_provider: APPLE`, `activated: true`. Issues tokens.
- `utils/displayName.generateUniqueDisplayName` builds a collision-free handle from the given/family
  name (falling back to the email).

## Client state (mobile)
- `store/auth.store.ts` (`useAuthStore`, **persisted**) holds `token`/`refreshToken`/`user`; read by
  `utils/api-fetch` for the Bearer + the 401 refresh-once retry (see `docs/modules/mobile.md`).
- `hooks/useAuth.ts` exposes `signIn`, `signUp`, `signInWithGoogle`, `signInWithApple`, `verifyCode`,
  `sendVerificationCode`, `deleteAccount`, `logout`. **`logout` resets every Zustand store** (auth,
  cards, categories, challenges, create, hostTutorial, lastChallenge, lastSeen, plans) so no per-user
  state leaks between accounts.
- Social buttons: `components/auth/{GoogleSignInButton,AppleSignInButton}.tsx`; Apple credential request
  via `utils/appleAuth.ts` (`requestAppleCredential`, `isAppleCancel`). Screens: `screens/auth/*`.

## Account deletion (App Store Guideline 5.1.1(v))
`DELETE /api/user/me` → `deleteMyAccount` (`controllers/user.controller.ts`) is a **hard delete**:
`User.destroy` (the model is not paranoid) with DB-level `ON DELETE CASCADE` removing the user's
challenges, participants, progress, measures, bingo cards and verification codes; the S3 profile
image is removed best-effort first. **Payment rows are kept** (their `user_id` / `challenge_id` are
set to null) so past revenue does not change. It refuses with **409** while the caller is *hosting* a
live challenge (`countLiveChallengesByOrganizer` — `ACTIVE`/`PENDING`/`INACTIVE`; `UNPAID`, `FINISH`
and `FINISHING` don't count) so other participants aren't stranded; the organizer clears that with
"End Challenge" in the challenge Settings screen.

Mobile: `hooks/useAuth.deleteAccount` calls `services/user.service.deleteAccount`, then `logout()`.
The entry point is the **"Delete Account" button at the bottom of `screens/dashboard/Profile.tsx`**,
behind a native confirm `Alert` (Cancel / Delete) — no password re-entry, no support contact.

**The button must render in every Profile mode except `edit`.** `Profile.tsx` opens in `setup` mode
when the signed-in user has no `displayName`, `country` or `timezone` — and **no creation path sets
`country` or `timezone`** (email sign-up sets neither of the three; Google/Apple set only a generated
`display_name`), so *every new account* lands in `setup` on its first Profile visit. Until 2026-10-21
the button was gated on `mode === 'view'`, which hid it from exactly the account an App Review
tester creates fresh; the app was rejected three times under 5.1.1(v) ("does not include an option to
initiate account deletion") on a build where deletion worked for any completed profile — see
`docs/deployment.md` § *App Review resubmission checklist*.

The admin's `DELETE /api/user/:id` applies the same live-challenge guard (409), refuses the admin's
own id (403), and revokes Apple access the same way.

### Revoking Sign in with Apple
Apple requires an app that offers account deletion to revoke the user's Sign in with Apple grant.
- **At sign-in** the mobile app sends Apple's one-time `authorizationCode` with the identity token
  (`utils/appleAuth.ts` → `services/auth.service.ts`). `signinWithApple` calls
  `appleAuth.service.storeAppleRefreshToken`, which exchanges the code for a refresh token and
  upserts it into `apple_tokens` with the `client_id` it was issued to — the identity token's `aud`,
  i.e. the bundle id on iOS or the Services ID on Android (the Android exchange also sends
  `APPLE_REDIRECT_URI`).
- **At deletion** the mobile app first checks `GET /api/user/profile`; for an Apple account
  (`auth_provider === 'apple'`) it asks Apple for a fresh credential and sends its `identityToken`
  and `authorizationCode` in the `DELETE /api/user/me` body (`services/user.service.ts`
  `appleDeletionCredential`). `storeAppleRefreshTokenFromCredential` verifies the token, requires its
  email to match the account, and stores the refresh token. This is what covers an account that
  signed in before any token was stored. If the user dismisses Apple's sheet the deletion still goes
  ahead, using whatever token is already stored.
- The controller then reads the row with `getAppleToken` **before** deleting the user (the row
  cascades away with them) and calls `revokeAppleAccess`.
- Both steps are best-effort: a failure is logged and never blocks sign-in or deletion. Both do
  nothing unless `APPLE_TEAM_ID`, `APPLE_KEY_ID` and `APPLE_PRIVATE_KEY` (the `.p8` key contents,
  `\n`-escaped) are set, because the exchange and the revoke need a client secret signed with that
  key. `[UNKNOWN — needs verification]` — never exercised against Apple.

## Edge cases
- **Unactivated email accounts** cannot obtain tokens; each signin attempt re-sends a fresh code
  (invalidating the previous one).
- **Apple first-vs-subsequent sign-in:** name/email only arrive the first time; later sign-ins rely on
  the token's `email` claim and the existing user row.
- **Duplicate email across providers:** users are keyed by `(email, role)`; a social sign-in
  `findOrCreateUser` matches the same email as an email/password account.
- **Refresh has no rotation/blacklist** — a stolen refresh token is valid until expiry.

## Implementation files
- Backend: `controllers/auth.controller.ts`, `routes/auth.route.ts`, `schemas/auth.schema.ts`,
  `services/{googleAuth,appleAuth}.service.ts`, `services/database.service/{user,verificationCode}.service.ts`,
  `services/email.service.ts` (code emails), `middleware/auth.ts`, `utils/{jwt,displayName}.ts`,
  `database/models/{User,VerificationCode}.ts`, domain `user.ts` / `verificationCode.ts`.
- Mobile: `hooks/useAuth.ts`, `services/auth.service.ts`, `store/auth.store.ts`, `utils/appleAuth.ts`,
  `components/auth/*`, `screens/auth/{SignIn,SignUp,ForgotPassword,VerifyCode}.tsx`.
- Admin: `services/authService.ts` (`/api/auth/signin` with `role:'admin'`), `lib/apiClient.ts`
  (refresh), `stores/authStore.ts` (see `docs/modules/admin.md`).

## Config
`JWT_SECRET`, `JWT_EXPIRES_IN`, `REFRESH_TOKEN_SECRET`, `REFRESH_TOKEN_EXPIRES_IN`, `GOOGLE_CLIENT_ID`,
`APPLE_CLIENT_ID` (bundle id), `APPLE_SERVICE_ID`, optionally `APPLE_TEAM_ID` / `APPLE_KEY_ID` /
`APPLE_PRIVATE_KEY` / `APPLE_REDIRECT_URI` (revocation, above), plus SMTP (Nodemailer) for verification emails. See
`apps/backend/.env.example`.

### Google OAuth clients — one project for every environment
**All three mobile environments use the `healthbingo-production` GCP project (`838580427533`).** The
stage project (`healthbingo-stage`, `820428742986`) has **no OAuth clients** and no configured consent
screen; building one out would also trap dev behind a *Testing*-status allowlist. Google sign-in here
is identity-only (no scopes reaching project data), so the clients are shared. Accepted trade-off: a
token minted by the dev app is audience-valid at the prod backend — not a privilege leak, since the
backend only reads an email claim and provisions a user in its own database, but auth-layer
environment isolation is nominal, not real.

| Client | ID | Consumed by |
|---|---|---|
| Web (server) | `838580427533-q3qp…` | `GoogleSignin.configure({ webClientId })` **and** backend `GOOGLE_CLIENT_ID` — these two **must match**, it is the `aud` claim the backend verifies |
| iOS | `838580427533-sid0…` | `googleIosClientId` in every `env/*/app.json`; its reversed form is hardcoded as the `CFBundleURLSchemes` entry in `ios/HealthBingo/Info.plist` (correct for all environments precisely *because* the clients are shared, so `set-env.mjs` does not template it) |
| Android | one per package + **SHA-1** pair | nothing at runtime — Play Services matches the calling APK against it |

`env/*/google-services.json` and `GoogleService-Info.plist` are **irrelevant to sign-in** —
`@react-native-google-signin/google-signin` uses the runtime `webClientId`, never those files. They
carry FCM/RTDB config only, which is why they legitimately point at `healthbingo-stage` for dev/stage.

**Android needs one OAuth client per signing certificate**, each holding a single package + SHA-1
(they cannot be edited to add a second fingerprint). Package is `com.healthbingo` — the Android
`applicationId`, **not** the `com.healthbingo.app` iOS bundle id. A missing client is the sole cause of
`DEVELOPER_ERROR`, surfaced by `screens/auth/SignIn.tsx` as `error.code === '10'`
(`CommonStatusCodes.DEVELOPER_ERROR`; the library's `statusCodes` export does **not** include it).
Fingerprints, from `apps/mobile/android/app/`:

| Keystore | SHA-1 | OAuth client |
|---|---|---|
| `debug.keystore` (all dev/debug builds) | `CB:40:C2:94:95:87:B2:63:8F:2A:09:06:5C:97:C1:54:0A:D4:03:0D` | "Android — debug keystore" |
| `healthbingo-release.keystore` (upload key) | `3B:FA:80:B6:6A:52:F4:6D:D0:68:E6:5B:77:F0:7C:36:6F:3C:E0:CD` | "Android — upload keystore" |

Both are in `healthbingo-production`. **Dev and prod sign-in verified working 2026-08-16; stage is
`[UNKNOWN — needs verification]`** — it is release-signed and shares every client, so its only
unverified dependency is `backend-stage`'s Heroku `GOOGLE_CLIENT_ID` matching the web client above.
Play App Signing needs no additional client — whichever certificate Play ships with is already
covered. Debug and release share the package name (`build.gradle` sets no `applicationIdSuffix`), so
the signing certificate is the only thing distinguishing them to Google.

**The (package name, SHA-1) pair is globally unique across all of Google Cloud**, and a **deleted
project holds its reservation for the full 30-day soft-delete window**. Creating a client then fails
with *"the Android package name and fingerprint are already in use"*, naming no culprit. This cost a
session in Aug 2026: dev sign-in regressed the day `health-bingo-a4f88` was deleted, because that
legacy project owned the debug key's client, and re-registering it in `healthbingo-production` was
blocked by its own tombstone. **Before deleting a Firebase/GCP project, delete its Android OAuth
clients first** — otherwise recover by restoring the project from IAM & Admin → Manage Resources
(*pending deletion* filter), deleting the client, and deleting the project again. Failing that,
regenerate `debug.keystore` for a fresh fingerprint; it is tracked in git, and changing it forces
everyone to uninstall existing debug builds.
