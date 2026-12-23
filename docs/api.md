# API

The backend (`apps/backend`) exposes a REST API. All routes are mounted under **`/api`**
(`apps/backend/src/routes/index.ts`). Consumers: `apps/admin`, `apps/mobile`, and the `apps/web` build
(blog only).

This is the full route map, verified against the route modules + controllers (2026-07-01). Exact
request/response **bodies** live in the Joi schemas (`src/schemas/*`) and controllers; per-feature
behavior is in `docs/features/*.md`.

## Conventions
- Base path: `/api`.
- **Auth:** JWT Bearer. Protected routes use `authMiddleware` (`Authorization: Bearer <accessToken>`),
  which verifies the token and loads `req.user`. Tokens are issued by `/api/auth/*`
  (access `24h`, refresh `7d` by default — see `docs/features/user-auth.md`).
- **Membership:** `requireMember` gates every play endpoint under `/api/challenge/:challenge_id`
  (`bingo-task` GET, `progress`, `message`, `measure`, `leaderboard`, `my-profile`): the caller must
  have a participant row with status `joined` or `finished`, otherwise 403.
- **Roles:** `requireUserRole([Role.ADMIN|USER])` gates admin/user endpoints; `requireParticipantRole([
  ParticipantRole.ORGANIZER|PARTICIPANT])` gates per-challenge actions (loads the caller's participant
  row for `:challenge_id`).
- **Validation:** Joi schemas (`src/schemas`) via `express-joi-validation` (`requestValidator.body|query|
  params`); failures return 4xx.
- **Response envelope:** most handlers return `{ message, data }`; list endpoints add a sibling
  `pagination` (`{ total, page, limit, totalPages }`). Errors return `{ error: { message, statusCode } }`
  via the central `errorHandler` — there is no top-level `message` on an error.
- **Cross-cutting:** Helmet, CORS (open `cors()`), compression, Morgan, global rate limiter
  (`RATE_LIMIT_MAX_REQUESTS` default 100 per `RATE_LIMIT_WINDOW_MS` default 15 min, per IP;
  `/api/blog/media/*` is exempt).
  `POST /api/payment/webhook` gets `express.raw` **before** the global `express.json()` so its
  signature can be verified over the exact bytes Stripe signed.

## System / test
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/health` | none | Liveness → `{ status:'OK', timestamp }`. |
| POST | `/api/test/advance-to-next-week` | **none** — dev/stage only | Runs the `advanceToNextWeek` job. |
| POST | `/api/test/send-notification-for-weigh-in` | **none** — dev/stage only | Runs the weigh-in reminder job. |
| POST | `/api/test/calculate-points` | **none** — dev/stage only | Runs the points-calculation job. |

> **`/api/test/*` is not mounted in production** (since 2026-08-04). They mount only when
> `NODE_ENV ∈ {development, stage}` — an **allowlist** over the raw variable, so any unrecognised,
> empty, or **unset** value leaves them off. `backend-prod` runs `NODE_ENV=production`;
> `backend-stage` runs `NODE_ENV=stage` — which the boot log reports as the running mode.
>
> Where they *are* mounted they remain **unauthenticated**, and each invokes a scheduled job across
> **every** matching challenge — advancing weeks, recalculating points, or pushing notifications to all
> participants. This is deliberate, so QA can force a week advance instead of waiting seven days;
> treat stage access accordingly. If it ever needs narrowing, the proposed mechanism is a
> shared-secret header (`x-test-token` against a `TEST_ROUTES_TOKEN` config var).

## `/api/auth` (`auth.route.ts`) — public except `/firebase-token`
| Method | Path | Auth | Controller |
|---|---|---|---|
| POST | `/signup` | **public** | `signup` (creates unactivated user, emails code). Body `email`, `password`, `first_name`, `last_name`, optional boolean `marketing_consent` (default `false`). |
| POST | `/signin` | **public** | `signin` (email/password; admin uses `role:'admin'`) |
| POST | `/google` | **public** | `signinWithGoogle` |
| POST | `/apple` | **public** | `signinWithApple` — `identityToken`, optional `fullName`, optional `authorizationCode` (stored for later revocation). The email is taken from the token only. |
| POST | `/send-verification-code` | **public** | `resendVerificationCode` |
| POST | `/verify-code` | **public** | `verifyCode` (activation or password reset) |
| POST | `/refresh-token` | refresh token | `refreshToken` (`validateRefreshToken` middleware) |
| GET | `/firebase-token` | user | `getFirebaseToken` (`firebaseAuth.controller.ts`) |

**`GET /api/auth/firebase-token`** mints a Firebase **custom token** for `req.user.id` via
`firebaseService.createCustomToken` and returns `{ message, data: { token } }`. The mobile client
exchanges it for a Firebase session so its direct RTDB reads satisfy the `auth != null` security
rules — the app's own JWT means nothing to Firebase. The uid is the HealthBingo `user.id`. See
`docs/features/chat.md` § *Authorizing the mobile RTDB reads*.

## `/api/user` (`user.route.ts`)
| Method | Path | Auth | Controller |
|---|---|---|---|
| POST | `/check-display-name` | **public** | `checkDisplayName` |
| POST | `/upload-image` | user | `uploadImage` (multipart). Images only (400 otherwise), 15 MB at most (413). |
| POST | `/fcm-token` | user | `registerFCMToken` |
| POST | `/admin` | admin | `createAdmin` |
| GET | `/profile` | user | `getProfile` |
| GET | `/search` | user | `searchUser` |
| GET | `/image-url` | user | `getImageUrl` |
| GET | `/export` | admin | `exportUserEmails` — query `search`, `marketing_consent` (`true`/`false`). Returns `{ users }`: **every** matching `role = user` row, unpaginated, ordered by email, with only `email`, `first_name`, `last_name`, `activated`, `marketing_consent`, `marketing_consent_at`. |
| GET | `/` | admin | `getAllUsers` — query `sort` (incl. `marketing_consent`), `desc`, `pageNumber`, `pageSize`, `search`, `role` (`user`/`admin`), `marketing_consent` (`true`/`false`; any other value is ignored). Never returns `password` or `fcm_token`; does return `marketing_consent` + `marketing_consent_at`. |
| POST | `/:id/marketing-opt-out` | admin | `optOutUserOfMarketing` — no body. Sets `marketing_consent = false` and stamps `marketing_consent_at`; returns `{ id, marketing_consent, marketing_consent_at }`. 409 when the user is not currently opted in (or does not exist). There is no admin opt-in. |
| PATCH | `/profile` | user | `updateProfile` — body any of `first_name`, `last_name`, `display_name`, `country`, `timezone`, `marketing_consent` (boolean; stamps `marketing_consent_at` only when the value changes). Any other key is a 400. |
| DELETE | `/remove-image` | user | `removeImage` |
| DELETE | `/me` | user | `deleteMyAccount` — optional body `identityToken` + `authorizationCode` (a fresh Apple credential, used to revoke Sign in with Apple). 409 while hosting a live challenge. |
| DELETE | `/:id` | admin | `deleteUserById` — 403 when the id is the caller's own account; 409 while the user hosts a live challenge. |

## `/api/blog` (`blog.route.ts`)
Blog posts for the marketing website. Behaviour and rules: `docs/features/blog.md`.

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/posts` | none | `getPublishedPosts` — every published post (all columns, `body` as HTML), newest `published_at` first. Read by the website build. |
| GET | `/media/:file` | none | `getMedia` — **302** to a one-hour presigned S3 URL for `blog/<file>`. 404 unless `file` is `<lowercase-letters-digits-hyphens>.(jpg\|png\|webp\|gif)`. Not rate limited. |
| GET | `/admin/posts` | admin | `getAllPosts` — drafts included, newest created first |
| POST | `/admin/posts` | admin | `createPost` — body: `title` (≤200), `description` (≤300), `body` (HTML, sanitised on save) required; optional `slug` (lowercase letters, digits, single hyphens; default derived from the title), `tags` (≤10 strings), `cover_image` (media path or `null`), `author` (default `Health Bingo`), `draft` (real boolean, default `true`). 409 if the slug is taken |
| PATCH | `/admin/posts/:id` | admin | `updatePost` — any of the create fields, at least one. 404 unknown id, 409 slug taken |
| DELETE | `/admin/posts/:id` | admin | `deletePost` |
| POST | `/admin/rebuild` | admin | `rebuildWebsite` — asks Cloudflare Pages to rebuild the website. **202** accepted; **409** `WEB_DEPLOY_HOOK_URL` unset; **424** Cloudflare refused or unreachable |
| POST | `/admin/images` | admin | `uploadPostImage` — multipart, field `image` (JPG/PNG/WebP/GIF, ≤15 MB) → `{ path: '/api/blog/media/<file>' }` |

Post writes never change the website; only `/admin/rebuild` does.

## `/api/pricing-tier` (`pricingTier.route.ts`)
Admin-only grant management. Behaviour and rules: `docs/features/pricing-tiers.md`.

| Method | Path | Auth | Controller |
|---|---|---|---|
| GET | `/grants` | admin | `getPricingTierGrants` — every grant with its `users` (`id`, `email`, `first_name`, `last_name`), newest start first |
| POST | `/grants` | admin | `createPricingTierGrant` — body: `tier` (`discounted`/`complimentary`), **either** `applies_to_all: true` (a real boolean) **or** `user_ids` (non-empty UUID array; both → 400), optional `starts_at` (ISO, default now; not in the past), `duration_days` (1–3650; omit for no end), `note`. Unknown user id → 400 |
| PATCH | `/grants/:id` | admin | `updatePricingTierGrant` — any of `ends_at` (ISO or `null`; must be after `starts_at`), `end_now: true` (ends it at the server's time; not together with `ends_at`; 400 on a grant that has not started — delete it instead), `note`, `user_ids` (replaces the list; 400 on an all-users grant) |
| DELETE | `/grants/:id` | admin | `deletePricingTierGrant` — only before `starts_at`; a started grant is ended via PATCH (400 otherwise) |

## `/api/challenge-category`, `/api/bingo-card`
| Method | Path | Auth | Controller |
|---|---|---|---|
| GET | `/api/challenge-category` | user | `getChallengeCategories` |
| POST | `/api/challenge-category` | admin | `createChallengeCategory` |
| GET | `/api/bingo-card` | user | `getBingoCards` |
| POST | `/api/bingo-card` | admin | `createBingoCard` |
| DELETE | `/api/bingo-card/:id` | admin | `deleteBingoCardById` |

## `/api/payment` (`payment.route.ts`)
| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/confirm` | user | Confirm a Stripe payment (`confirmPaymentSchema`). When the intent has succeeded and belongs to an unpaid challenge the caller organizes, the challenge is activated here. `data` carries `success`, `error`, `status`, `payment_intent_id`, `amount` and `currency` — never the intent's client secret. |
| GET | `/client-secret` | user | Stripe PaymentIntent client secret (`getClientSecretSchema`). Query: `challenge_id` **or** `payment_intent_id` (legacy clients). For an `UNPAID` challenge organized by the caller the intent is first re-priced to the organizer's current pricing tier and currency and replaced if either changed, so the returned `payment_intent_id` may differ from the stored one. **409** when nothing is owed (complimentary), **403** unless the challenge or intent belongs to a challenge the caller organizes, **404** unknown challenge. |
| GET | `/plans` | user | Payment plans (from `PaymentPlans` in `@healthbingo/domain`) — the standard USD catalogue, the same for every user. |
| GET | `/pricing` | user | The caller's `TierPricing`: `tier`, `currency`, `plans.{premium,pro}` and `upgrade`, each `{ price (cents), apple_product_id? }`. No Apple ids for `complimentary`. Optional `promo_label` (string) only when `tier` is `discounted` and the active grant has a note. `currency` is the caller's local currency when the `X-Local-Currency` header is sent, otherwise USD; the same header sets the charge currency on `/client-secret`, challenge creation, plan changes and `/upgrade` (`features/pricing-tiers.md` § *Currency*). |
| POST | `/complimentary` | user — **must be the challenge's organizer** (403), and the organizer's tier must be `complimentary` (403) | `activateComplimentary` (`complimentarySchema`): `challenge_id`, `action`. `purchase` activates an `UNPAID` challenge; `upgrade` moves a paid Premium challenge to Pro. 400 when the challenge is in the wrong state. |
| POST | `/apple/verify` | user — **must be the challenge's organizer** (403 otherwise) | Verify an Apple IAP receipt + activate (`verifyApplePaymentSchema`). A `transaction_id` already recorded against a **different** challenge is rejected **409** — one purchase activates one challenge. `data.type` is `purchase`, `upgrade`, or `already_applied` when the receipt's transaction was recorded for this challenge before (a retry; it also completes an activation or upgrade that did not finish the first time). |
| POST | `/webhook` | **none — signature-verified** | Stripe webhook (raw body + `stripe-signature`). |
| GET | `/revenue/{total,daily,weekly,monthly,range}` | admin | Revenue per currency. `total` → `{ totalRevenue: [{ currency, revenue }] }`; `range` → `revenue` in the same shape plus `paymentHistory`; the others → rows of `{ date\|week\|month, currency, revenue }`. |

Both `/apple/verify` and the Stripe `charge.succeeded` webhook funnel into
`challengeActivation.service` (activate once). See `docs/features/challenge-payments.md`.

## `/api/challenge` (`challenge.route/`)
Top-level (`index.ts`), all require `authMiddleware`:
| Method | Path | Auth | Controller |
|---|---|---|---|
| GET | `/me` | user | `getMyChallenges` |
| GET | `/invitation/:invitation_code` | user | `getChallengeByInvitationCode` |
| POST | `/invitation/join` | user | `joinChallenge` |
| POST | `/invitation/reject` | user | `rejectChallenge` |
| POST | `/` | user | `createChallenge` |
| GET | `/:challenge_id/my-profile` | user | `getMyProfile` |
| PATCH | `/:challenge_id` | organizer | `updateChallenge` — see the plan-change rule below |
| POST | `/:challenge_id/finish` | organizer | `finishChallenge` — ends the challenge now (`FINISH`); scores and closes the week in play first, and posts the completion message to chat. 400 if already `FINISH`. Detail in `features/create-challenge.md` § *Related flows*. |
| POST | `/:challenge_id/upgrade` | organizer | `upgradeChallengeToPro` |
| POST | `/:challenge_id/upgrade/confirm` | organizer | `confirmChallengePlanUpgrade` |
| GET | `/:challenge_id/leaderboard/:week_number/:measure_type` | user | `getLeaderboard` |

> **Plan limits are enforced server-side** (since 2026-08-05) on `POST /`, `PATCH /:challenge_id`, and
> `POST /:challenge_id/participant`: `duration > maxWeek` or a participant count over
> `maxParticipants` returns **400**. Capacity counts participant **rows**, and the organizer always has
> one — so `maxParticipants: 3` means the organizer plus two invitees. `duration` must also be an
> integer ≥ 1.
>
> **`plan` on `PATCH /:challenge_id` is a paid transition, not a field edit** (since 2026-08-05).
> It is accepted **only** while the challenge is `UNPAID`, and only together with a Stripe
> PaymentIntent repriced to the new plan — otherwise **403** (`/upgrade` owns paid plan changes),
> **400** for a Free target, **409** while a payment on the outgoing intent is settling. Previously
> the field was written straight through, which handed out Pro for free. `duration` and the other
> fields are unaffected. Logic in `services/challengePlan.service.ts`.

Sub-routers (mounted under `/:challenge_id/…`, `mergeParams`):
| Mount | Method + path | Auth | Controller |
|---|---|---|---|
| `/bingo-task` | POST `/:week_number` | organizer | `addBingoTask` |
| | GET `/:week_number` | user | `showBingoTask` |
| `/progress` | POST `/` | user | `startProgress` |
| | PATCH `/:card_number/:action` | user | `actionProgress` |
| | GET `/` | user | `getProgress` (`?week=`) |
| `/message` | GET `/` | user | `getMessages` (paginated) |
| | POST `/` | user | `sendMessage` (multipart image) |
| `/measure` | POST `/` | user | `measurement` |
| | GET `/history` | user | `getHistory` |
| | GET `/` | user | `getCurrentWeekMeasures` |
| `/participant` | GET `/` | organizer | `getParticipants` |
| | POST `/` | organizer | `createParticipants` |
| | DELETE `/:id` | organizer | `removeParticipant` |

Admin sub-router — mounted at `/api/challenge/admin` with `authMiddleware` + `requireUserRole([ADMIN])`:
| Method | Path | Controller |
|---|---|---|
| GET | `/api/challenge/admin/` | `getAllChallengesAdmin` |
| POST | `/api/challenge/admin/:challenge_id/start-next-week` | `startNextWeek` |
| DELETE | `/api/challenge/admin/:challenge_id` | `deleteChallengeAdmin` |
| PATCH | `/api/challenge/admin/:challenge_id/status` | `updateChallengeStatus` |
