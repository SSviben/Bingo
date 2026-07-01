# Feature: User authentication

Account sign-up/sign-in for the mobile app, plus admin sign-in for the dashboard. Supports
**email/password** (with email verification), **Google**, and **Apple** sign-in, and JWT access +
refresh tokens. Password reset and account activation share a 6-digit email code flow.

## Endpoints (`routes/auth.routes.ts`, mounted at `/api/auth`)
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

## Verification codes (`services/database.service/verificationCode.service.ts`)
- `generateVerificationCode(email, type, userId?)` — 6-digit code (`CODE_LENGTH`), **15-minute** expiry
  (`EXPIRATION_MINUTES`). Only **one active code** per `(email, type, user_id)`: any existing row is
  destroyed before inserting the new one.
- `verifyCode(code, type, email)` — returns `false` if no matching **unused** row or if expired;
  otherwise marks it `used` and returns `true`.
- Types: `ACCOUNT_ACTIVATION` (post-signup / unactivated signin) and `PASSWORD_RESET`.
- **`verify-code` controller** (`verifyCode`): validates the code, then either sets a new bcrypt-hashed
  password (`PASSWORD_RESET` + `password`) or activates the account, and returns `{ token, refreshToken,
  user }`.

> ⚠ **Known security risk (do not "fix" as part of docs — flagged in `known-issues.md`).** In the
> `verifyCode` controller the account mutation (activate / password reset) currently runs **before** the
> `if (!isVerified)` guard, so an **invalid or expired code still activates the account / resets the
> password** (the endpoint then returns "Invalid code"). The mutation should be gated on `isVerified`
> first. Treat as a Workflow-2 fix in a later, code-focused session.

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

## Edge cases
- **Unactivated email accounts** cannot obtain tokens; each signin attempt re-sends a fresh code
  (invalidating the previous one).
- **Apple first-vs-subsequent sign-in:** name/email only arrive the first time; later sign-ins rely on
  the token's `email` claim and the existing user row.
- **Duplicate email across providers:** users are keyed by `(email, role)`; a social sign-in
  `findOrCreateUser` matches the same email as an email/password account.
- **Refresh has no rotation/blacklist** — a stolen refresh token is valid until expiry.

## Implementation files
- Backend: `controllers/auth.controller.ts`, `routes/auth.routes.ts`, `schemas/auth.schema.ts`,
  `services/{googleAuth,appleAuth}.service.ts`, `services/database.service/{user,verificationCode}.service.ts`,
  `services/email.service.ts` (code emails), `middleware/auth.ts`, `utils/{jwt,displayName}.ts`,
  `database/models/{User,VerificationCode}.ts`, domain `user.ts` / `verificationCode.ts`.
- Mobile: `hooks/useAuth.ts`, `services/auth.service.ts`, `store/auth.store.ts`, `utils/appleAuth.ts`,
  `components/auth/*`, `screens/auth/{SignIn,SignUp,ForgotPassword,VerifyCode}.tsx`.
- Admin: `services/authService.ts` (`/api/auth/signin` with `role:'admin'`), `lib/apiClient.ts`
  (refresh), `stores/authStore.ts` (see `docs/modules/admin.md`).

## Config
`JWT_SECRET`, `JWT_EXPIRES_IN`, `REFRESH_TOKEN_SECRET`, `REFRESH_TOKEN_EXPIRES_IN`, `GOOGLE_CLIENT_ID`,
`APPLE_CLIENT_ID` (bundle id), `APPLE_SERVICE_ID`, plus SMTP (Nodemailer) for verification emails. See
`apps/backend/.env.example`.
