# Module: backend (`@healthbingo/backend`)

Express + TypeScript + Sequelize REST API. Path: `apps/backend`. Node 24.13.1 (`engines` floor `>=22.9.0`).
Layering: `routes/ → controllers/ → services/ → database/models/`.

## Responsibilities
- Single source of truth for all domain data (PostgreSQL via Sequelize).
- Auth (email/password + Google + Apple), JWT issuance, account verification.
- Challenge lifecycle, bingo cards/tasks, participants, progress, measures, messages.
- Payments and revenue via Stripe + Apple IAP.
- Push notifications + realtime chat data via Firebase/FCM.
- Media uploads via AWS S3.
- Scheduled jobs (node-cron): week advancement, weigh-in reminders, points calculation.

## Bootstrap (`src/index.ts`)
Imports the central `env` (`config/env.ts`, which calls `dotenv.config()`); builds the Express app: Helmet, CORS, compression, `express.json({limit:'10mb'})`
(with `express.raw({type:'application/json'})` mounted on `/api/payment/webhook` **before** it, so Stripe's signature can be checked against the exact bytes it signed — `express.raw` marks the body parsed, so the JSON parser skips that route), Morgan logging, the global
`rateLimiter`, mounts all routes under `/api`, then `notFoundHandler` + `errorHandler`. On listen it
calls `setupDatabase()` (`database/index.ts`) and `startJobScheduler()` (`jobs/index.ts`). `trust proxy`
is set to 1 so the rate limiter keys on the client address behind Heroku's router, and a process-level
`unhandledRejection` handler logs instead of letting a stray async error end the process. The daily
jobs run from a list in `jobs/index.ts`, each in its own try/catch, so one failing job does not skip
the others. Before running, `claimDailyRun` inserts today's Sydney date into `job_runs`; the insert
succeeds for one process only, so several web dynos firing the same cron run the jobs once. The date
is computed in Node (`sydneyDate`) and passed as a bind parameter, never taken from the database
clock: the cron fires at Sydney midnight, and a database clock a moment behind the dyno would still
report yesterday, find yesterday's row and skip the whole night. If the
claim itself errors (for example the table is missing), the jobs run anyway.

## Structure (`src/`)
| Dir | Role |
|---|---|
| `config/` | Central env/config module. `env.ts` calls `dotenv.config()` then exports a typed `env` snapshot of every backend environment variable (with defaults applied), including `env.firebaseServiceAccount` — the Firebase admin `ServiceAccount` assembled from `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` (private-key `\n` escapes are un-escaped at runtime). `index.ts` re-exports `env`. All backend modules import config from here instead of reading `process.env` directly — the only exception is `database/config.js`, which `sequelize-cli` loads outside the TS build (its own `require('dotenv')`). |
| `routes/` | HTTP route definitions (`*.route.ts` + the `challenge.route/` sub-directory). |
| `controllers/` | Request handlers (HTTP ↔ services). |
| `services/` | Business logic + external integrations + `database.service/` data-access layer. |
| `database/` | Sequelize `models/`, `migrations/` (33), `seeders/` (3), `config.js`, setup `index.ts`. `index.ts` builds the Sequelize instance directly from the central `env` (`DATABASE_URL`; Postgres SSL enabled for every env except `development`). `config.js` is a **separate** plain-JS config consumed only by `sequelize-cli` (`.sequelizerc` → `config.js`), which runs in Node without TypeScript; it necessarily duplicates the same dialect/SSL settings. |
| `schemas/` | Joi validation schemas, applied via `requestValidator`. |
| `middleware/` | Auth, permissions, validation, upload, rate limiting, error/notFound handlers. |
| `jobs/` | node-cron jobs + scheduler. |
| `interfaces/` | Barrel re-exporting `@healthbingo/domain` + the backend-only `AuthRequest` (extends `express.Request`). All backend modules import domain types from `../interfaces`. |
| `constants/` | Backend-only constants + re-export shims over `@healthbingo/domain`: `awards.ts` passes award maps through; `plan.ts` re-exports `PaymentPlans` + rebuilds the Apple IAP product IDs (standard **and** discounted) by layering `APPLE_IAP_*_ID` env overrides on package defaults; `payment.ts` holds the backend-only Stripe webhook `PAYMENT_EVENT_TYPES` (which event types get recorded at all) and `REVENUE_PAYMENT_TYPES` (which recorded rows count as revenue — **the two are deliberately different sets**, because Stripe records multiple rows per purchase); `challenges.ts` holds `FINISHING_GRACE_HOURS` (hours a challenge sits in `FINISHING` before `moveFinishingChallenges` promotes it to `FINISH`). |
| `utils/` | Pure helpers (see below). |

## Controllers (`src/controllers`)
Each exported handler is `(req: AuthRequest, res, next?)`; validation is done upstream by Joi, errors
funnel to `next(new AppError(...))`.
| File | Exported handlers | Purpose |
|---|---|---|
| `auth.controller.ts` | `signup`, `signin`, `signinWithGoogle`, `signinWithApple`, `resendVerificationCode`, `verifyCode`, `refreshToken` | Email + social auth; issues JWT + refresh token; email verification / password-reset codes. |
| `firebaseAuth.controller.ts` | `getFirebaseToken` | Mints a Firebase **custom token** for `req.user.id` (`firebaseService.createCustomToken`) so the mobile client can sign in to Firebase and pass the RTDB `auth != null` rules. Kept out of `auth.controller.ts`, which is already over the 200-line budget. Rethrows an incoming `AppError` untouched so the 401 for a missing `req.user` is not flattened to a 500. See `docs/features/chat.md`. |
| `user.controller.ts` | `checkDisplayName`, `getProfile`, `getAllUsers`, `searchUser`, `updateProfile`, `uploadImage`, `removeImage`, `getImageUrl`, `registerFCMToken`, `deleteUserById`, `deleteMyAccount`, `createAdmin` | Profile, S3 avatar upload/presign/remove, FCM token registration, admin creation, account deletion. `getAllUsers` builds its query from `parseUserFilters` plus sort/paging; `updateProfile` stamps marketing consent only on change (`features/user-auth.md` § *Marketing consent*). |
| `userConsent.controller.ts` | `optOutUserOfMarketing` | Admin-only one-way marketing opt-out (`POST /api/user/:id/marketing-opt-out`). See `docs/features/user-auth.md` § *Marketing consent*. |
| `userExport.controller.ts` | `parseUserFilters(query)`, `exportUserEmails` | `parseUserFilters` reads `search`, `role` (only `user`/`admin`) and `marketing_consent` (only the strings `true`/`false`) off a query into `UserFilterParams`, dropping anything else — shared with `getAllUsers` so list and export filter identically. `exportUserEmails` (admin) forces `role = user` over the parsed filters and returns `getUserEmailList` as `{ users }`. |
| `challenge.controller.ts` | `getMyChallenges`, `getChallengeByInvitationCode`, `joinChallenge`, `rejectChallenge`, `createChallenge`, `getMyProfile`, `updateChallenge`, `finishChallenge`, `upgradeChallengeToPro`, `confirmChallengePlanUpgrade` | Core challenge lifecycle (see createChallenge logic below). Largest file (708 lines, split candidate — known-issues #7). |
| `adminChallenge.controller.ts` | `getAllChallengesAdmin`, `startNextWeek`, `deleteChallengeAdmin`, `updateChallengeStatus` | Admin-only challenge operations (mounted under `/challenge/admin`). `startNextWeek` branches on the challenge's current status (INACTIVE / ACTIVE / PENDING); all three branches end the same way — `notifyChallengeUpdated` then `postWeighInPromptIfDue`. |
| `bingoCard.controller.ts` | `getBingoCards`, `createBingoCard`, `deleteBingoCardById` | Bingo-card template CRUD. |
| `bingoTask.controller.ts` | `addBingoTask`, `showBingoTask` | Per-week board tasks. |
| `progress.controller.ts` | `startProgress`, `actionProgress`, `getProgress` | Player board progress; `actionProgress` marks/unmarks cells + sets completion. |
| `measure.controller.ts` | `measurement`, `getCurrentWeekMeasures`, `getHistory` | Weigh-in logging + history. |
| `message.controller.ts` | `sendMessage`, `getMessages` | Challenge chat (persist + fan-out via Firebase/FCM). |
| `participant.controller.ts` | `getParticipants`, `createParticipants`, `removeParticipant` | Participant management. |
| `leaderboard.controller.ts` | `getLeaderboard` | Ranked standings by week + measure type (uses `utils/ranking`). |
| `payment.controller.ts` | `getClientSecret`, `getPaymentPlans`, `confirmPayment`, `verifyApplePayment`, `paymentWebhook`, `getTotalRevenueController`, `getDailyRevenueController`, `getWeeklyRevenueController`, `getMonthlyRevenueController`, `getRevenueByDateRangeController` | Stripe intents + webhook, Apple IAP verify, revenue reporting. `paymentWebhook` **verifies the `stripe-signature` header first** (400 on a bad/missing signature, 500 if `STRIPE_WEBHOOK_SECRET` is unset — it fails closed, never open), then records the payment **before** activating on `charge.succeeded`; its catch always responds (`500`, guarded on `res.headersSent`) — returning nothing would leave Stripe waiting until timeout and retrying for the wrong reason. `verifyApplePayment` requires the caller to be the challenge's organizer (403) and rejects a `transaction_id` already recorded against another challenge (409). |
| `pricing.controller.ts` | `getPricing`, `activateComplimentary` | The caller's tier pricing, and payment-free activation/upgrade for a complimentary organizer. See `docs/features/pricing-tiers.md`. |
| `pricingTier.controller.ts` | `getPricingTierGrants`, `createPricingTierGrant`, `updatePricingTierGrant`, `deletePricingTierGrant` | Admin CRUD for pricing tier grants. |
| `blog.controller.ts` | `getPublishedPosts`, `getAllPosts`, `createPost`, `updatePost`, `deletePost`, `rebuildWebsite` | Blog post CRUD, and the admin-triggered website rebuild. See `docs/features/blog.md`. |
| `blogMedia.controller.ts` | `uploadPostImage`, `getMedia` | Blog image upload to S3 and the public redirect that serves it. |
| `challengeCategory.controller.ts` | `getChallengeCategories`, `createChallengeCategory` | Category catalogue. |

**`createChallenge` logic (the central flow):** validates custom cards are not on the Free plan →
resolves the `PaymentPlans` entry and rejects an over-budget `duration` or seat count **before
writing anything** (the plan lookup was moved above the card creation for exactly this reason —
failing after it left orphan `BingoCard` rows) → creates any custom `BingoCard`s → generates an
invitation code → looks up the category → for paid plans creates a Stripe payment intent → derives status (FREE → ACTIVE if starting
today else PENDING; paid → UNPAID) → persists the challenge → pushes the organizer into the
participant list, emails the rest, creates participant rows (organizer JOINED, others PENDING) →
builds the week-1 `BingoTask` by shuffling default + custom card ids → if the derived status is
ACTIVE, calls `postWeighInPromptIfDue` (which posts the "log your weight" system message only for a
Pro challenge in a `tracks_weight` category) → responds with the challenge + Stripe `client_secret`.

## Services — integrations (`src/services`)
| File | Exports | Purpose / logic |
|---|---|---|
| `stripe.service.ts` | `stripeService` (class) | `createPaymentIntent` (always stamps `user_id` into the intent metadata — this is what the webhook reads back), `confirmPayment`, `cancelPaymentIntent`, `getClientSecret` (retrieves an existing intent; it never re-prices, which is why a plan change has to mint a new one), `constructWebhookEvent(payload, signature, secret)` (throws unless Stripe signed those exact bytes — the Stripe SDK stays behind this service, so the controller never touches it directly). |
| `email.service.ts` | `emailService` (class) | Nodemailer transporter + HTML templates: `sendEmail`, `sendInvitationEmail`, `sendVerificationEmail`, `verifyConnection` (private template/logo helpers). |
| `firebase.service.ts` | `firebaseService` (class) | Firebase Admin wrapper: auth (`verifyIdToken`, user CRUD, custom tokens), FCM (`sendToTopic`/`sendToToken`/`sendMulticast`, topic sub/unsub), Firestore doc CRUD + `queryDocuments`, RTDB writers `writeMessageNotification` / `writeChallengeUpdateNotification`, plus getters + `verifyConnection`. |
| `notification.service.ts` | `sendMessageNotification`, `notifyChallengeUpdated` | `sendMessageNotification` composes + sends a chat push via `firebaseService` (skips the sender, and participants who are not JOINED or have no `fcm_token`/`push_reminders`; one token → `sendToToken`, several → `sendMulticast`). `notifyChallengeUpdated(challengeId)` wraps `firebaseService.writeChallengeUpdateNotification` in the swallow-and-log the **15** call sites all wrote by hand — every caller treats a Firebase outage as non-fatal, so no caller should re-implement that. |
| `systemMessage.service.ts` | `WEIGH_IN_PROMPT`, `postSystemMessage`, `postWeighInPromptIfDue` | **Sole producer of `sent_by: 'System'` messages.** `postSystemMessage(challengeId, content)` persists the `Message`, writes the RTDB stub, and sends the FCM push — the three-step block that was copy-pasted at nine sites. Every step is inside one try/catch that logs and swallows: a system message is an aside to whatever the caller is really doing, and none of the callers ever aborted on a notification failure. `postWeighInPromptIfDue({id, category_id, plan})` adds the gate the weigh-in callers share — plan is `PRO` **and** the category has `tracks_weight` — and checks `plan` first so a non-Pro challenge never pays for the category lookup. Caller-specific conditions (challenge is ACTIVE, `!wasAlreadyActive`) stay at the call site. |
| `googleAuth.service.ts` | `verifyGoogleToken(idToken)` | Verifies a Google ID token. |
| `appleAuth.service.ts` | `verifyAppleToken`, `storeAppleRefreshToken`, `storeAppleRefreshTokenFromCredential`, `getAppleToken`, `revokeAppleAccess` | Verifies the Sign in with Apple identity token (multi-audience iOS/Android); stores and revokes the Apple refresh token. See `docs/features/user-auth.md` § *Revoking Sign in with Apple*. |
| `appleIap.service.ts` | `verifyAppleReceipt`, `getReceiptPurchases` | Verifies App Store IAP receipts (production endpoint, sandbox fallback on status `21007`); uses `APPLE_IAP_SHARED_SECRET`. |
| `challengePlan.service.ts` | `checkPlanDuration`, `checkPlanCapacity`, `repricePlanChange` | `checkPlanDuration(planId, duration)` and `checkPlanCapacity(planId, participantCount)` return an `AppError` or `null`, enforcing `PaymentPlans[].maxWeek` / `.maxParticipants` — which until 2026-08-05 were checked **only** in five mobile screens, so the API happily accepted a 52-week Free challenge with 50 players. **Capacity counts participant *rows*, not invitations:** the organizer always gets a row, so they occupy a seat (`maxParticipants: 3` = organizer + 2 invitees). Enforced at the three write points — `createChallenge` (before any row is written), `createParticipants` (existing rows + new emails), and `updateChallenge` (effective plan × effective duration, plus a re-count because a downgrade can leave a challenge over the new plan's seats). | Guards the **only** unpaid plan change. `PATCH /api/challenge/:id` used to write `plan` straight through, so an organizer could set `plan: 'pro'` on a live Free challenge and take Pro for nothing, or flip an UNPAID Premium to Pro and settle the original Premium-priced intent. Now: a plan change is rejected **403** unless the challenge is `UNPAID` (paid challenges go through `/upgrade`), **400** if the target is Free, and **409** if the outgoing intent is already `succeeded`/`processing` — settling that one after re-pointing the challenge would leave the payer funding an intent nothing references. Otherwise it mints a fresh PaymentIntent at the new plan's price, returns its id for the caller to persist, then cancels the superseded intent (best-effort — a cancel failure is logged, never fatal). Mobile re-reads `challenge.payment_intent_id` and calls `GET /api/payment/client-secret`, so no response-shape change was needed. |
| `pricingTier.service.ts` | `resolvePricingOffer`, `resolvePricingTier`, `getPlanPrice`, `getUpgradePrice`, `buildTierPricing`, `listApplePurchaseMatches` | Which tier a user has right now and what each plan/upgrade costs at it; lists the receipt entries that are this app's products. See `docs/features/pricing-tiers.md`. |
| `applePurchase.service.ts` | `selectApplePurchase`, `finishAppliedPurchase` | Picks which receipt entry pays for a challenge, skipping transactions already recorded; completes a purchase that was recorded but never took effect. See `docs/features/challenge-payments.md` § *Choosing the receipt entry*. |
| `paymentIntent.service.ts` | `mintPaymentIntent`, `cancelPaymentIntentQuietly`, `syncPaymentIntent` | Stripe PaymentIntent creation/cancellation for a challenge, and the pay-time re-pricing behind `GET /api/payment/client-secret`. |
| `challengeActivation.service.ts` | `activateChallengeAfterPayment` | Shared post-payment activation used by the Stripe webhook, the Apple IAP verify endpoint, **and complimentary activation**: sets challenge ACTIVE/PENDING, notifies clients, starts the first bingo task, and calls `postWeighInPromptIfDue` — gated on `!wasAlreadyActive` so a redelivered webhook does not re-post the prompt. |
| `blog.service.ts` | `BLOG_MEDIA_PATH`, `BLOG_MEDIA_FILE`, `stripMediaHost`, `sanitizePostBody`, `slugify`, `requestWebRebuild` | Blog body sanitising, slug derivation, and the Cloudflare deploy-hook call. See `docs/features/blog.md`. |
| `s3.service.ts` | `uploadBlogImageToS3`, `uploadImageToS3`, `getPresignedUrl`, `deleteImageFromS3`, `isS3Key`, `getUserWithPresignedImage`, `getUsersWithPresignedImages` | AWS S3 avatar storage + presigned-URL hydration helpers (generic over `{image?}`). |

## Services — data access (`src/services/database.service`)
Thin Sequelize query modules, re-exported by `database.service/index.ts`. Naming: `get*` (read),
`create*`/`update*`/`delete*` (write). Key non-obvious ones:
| File | Notable exports |
|---|---|
| `user.service.ts` | `getUserById`, `getUserByEmailAndRole`, `getUserByDisplayName`, `getUsers` (paged/sorted via `GetUsersQueryParams`, hiding only `password`/`fcm_token`), `getUserEmailList` (unpaginated, six export columns, ordered by email), `createUser`, `findOrCreateUser` (social login), `updateUser`, `withdrawMarketingConsent` (sets consent `false` + date only where it is `true`; returns the date or `null`), `deleteUser`. |
| `challenge.service.ts` | `getChallengeById`, `getChallengeByInvitationCode`, `getChallengesByStatuses`, `countLiveChallengesByOrganizer`, `getAllChallenges` (admin paging), `create/update/deleteChallenge`, `getChallengeByPaymentIntentId`. |
| `revenue.service.ts` | `getTotalRevenue`, `getRevenueByDateRange`, `getDailyRevenue`, `getWeeklyRevenue`, `getMonthlyRevenue` | Revenue sums, always split by currency. `sumByCurrency(extraWhere)` groups by `UPPER(currency)`; `sumByPeriod(unit)` also groups by `DATE(DATE_TRUNC(unit, created_at))`. |
| `payment.service.ts` | `createPayment`, `getPaymentByStripePaymentId` (any recorded payment with that provider transaction id, any type — this is what detects an Apple receipt replayed against a second challenge), `getSucceededPaymentByPaymentIntentId`, and `getPaymentsByDateRange` (the payment-history list). **It and every sum in `revenue.service.ts` filter `status: 'succeeded'` + `type IN REVENUE_PAYMENT_TYPES`** (`constants/payment.ts`): Stripe writes several rows per purchase, so only `charge.succeeded` counts there, plus `apple_iap.purchase` / `apple_iap.upgrade` — until 2026-08-05 the filter was `charge.succeeded` alone and **every iOS sale was missing from the dashboard**. `getSucceededPaymentByPaymentIntentId` deliberately keeps the bare `charge.succeeded` literal: it resolves one specific Stripe charge, not revenue. `getPaymentsByDateRange` attributes each payment to its challenge through **`payments.challenge_id`** (migration `034`); the previous `payment_intent` join only ever resolved Stripe rows, leaving every Apple payment unattributed. **`createPayment` is idempotent:** it catches Sequelize's `UniqueConstraintError` from `payments_stripe_payment_id_type_unique`, re-reads the row by `(stripe_payment_id, type)` and returns it, so a redelivered webhook or repeated Apple verify records nothing new but callers still get a `Payment`. It rethrows if the lookup finds nothing, so a genuine constraint failure is never swallowed. |
| `participants.service.ts` | `getParticipantByUserIdAndChallengeId` (used by `requireParticipantRole`), `getParticipantByEmailAndChallengeId`, `getParticipants`, `getParticipantById`, `updateParticipant`, `createParticipants`, `removeParticipantById`. |
| `progress.service.ts` | `getProgress`, `getMyProgress`, `getProgressesByBingoTask`, `createProgress`, `updateProgress`. |
| `bingoTask.service.ts` | `getCurrentBingoTask`, `getLatestBingoTask`, `getBingoTask`, `createBingoTask`, `updateBingoTask`. |
| `bingoCard.service.ts` | `createBingoCards`, `getBingoCards`, `getBingoCardsByIds`, `createBingoCard`, `deleteBingoCard`. |
| `measure.service.ts` | `createMeasure`, `getMeasures`, `getMeasuresByWeekNumber`, `getMeasuresByChallenge`. |
| `pricingTierGrant.service.ts` | `getActiveGrants`, `listGrants`, `getGrantById`, `createGrant`, `updateGrant`, `deleteGrant`, `countUsersByIds`. |
| `blogPost.service.ts` | `listBlogPosts`, `listPublishedBlogPosts`, `getBlogPostById`, `getBlogPostBySlug`, `createBlogPost`, `updateBlogPost`, `deleteBlogPost`. |
| `message.service.ts` | `createMessage`, `getMessages`. |
| `challengeCategory.service.ts` | `getAllChallengeCategories`, `getChallengeCategoryById`, `createChallengeCategory`, `getWeightTrackingCategoryIds`, `isWeightTrackingCategory`. The last two answer "does this challenge do weigh-ins?" from the category's `tracks_weight` column, replacing a hardcoded UUID (`docs/data-model.md`). The id set is **memoised in a module-level promise** — categories are effectively static, and the six call sites only hold a `category_id`, so a per-request query would be wasteful (the notification job checks it once per active challenge). The promise is cleared on `createChallengeCategory` and reset on load failure so an error is not cached. Callers wanting a single check use `isWeightTrackingCategory`; `jobs/notification.ts` takes the raw `Set` because `Array.filter` cannot await. |
| `verificationCode.service.ts` | `generateVerificationCode`, `verifyCode`. |

## Jobs (`src/jobs`)
`startJobScheduler()` (`index.ts`) is `async` and pulls in node-cron via a dynamic `await import('node-cron')` (required under the `node16` module resolution so the CommonJS `node-cron` interops cleanly), then registers `runDailyJobs` on `0 0 * * *`, `Australia/Sydney`. `runDailyJobs` runs the jobs sequentially inside one try/catch: `calculatePoints` → `advanceToNextWeek` → `expireElapsedChallenges` → `moveFinishingChallenges` → `sendNotificationForWeighIn` → `sendAutoRolloverReminder`.
| File | Export(s) | Logic |
|---|---|---|
| `pointCalculator.ts` | `calculatePoints`, `calculatePointsForBingoTask(bingoTask)` | `calculatePoints` runs only for ACTIVE challenges whose `starting_day_of_week` is today, on the current bingo task. Per task it computes **bingo-completion** points (first completer +3 = COMPLETE+WINNER, others +1 = COMPLETE), **weight-loss** points (Pro only; top %-loser +3 = HIGHEST+ANY, others +1 = ANY), and a **streak** bonus (+1 if the participant earned any award the previous week), then writes `participant.points` and `progress.awards`. **Idempotency:** a participant whose `progress.points_earned` is already `> 0` is **skipped** — `participant.points` is a running total, so a second pass over the same task would credit it twice, and the rewrite of `progress.awards` would corrupt next week's **streak** bonus (which reads the previous week's awards) for anyone who un-marked a cell after scoring. A genuine zero recomputes to zero from unchanged inputs, so re-running over it is harmless; that is why `points_earned > 0`, not "row exists", is the marker. Also called outside the nightly run by `finishChallenge` (a host ending early scores the week in play — `features/create-challenge.md`) and by the admin start-next-week action. Reachable before the guard via `POST /api/test/calculate-points`, and in production whenever `advanceToNextWeek` failed after `calculatePoints` succeeded, leaving the task `InProgress` to be scored again on the next matching weekday. **Note:** point values are hardcoded (3/1) rather than summed from the domain `AwardPoints` map — they happen to agree with it today, but nothing enforces that. |
| `advanceToNextWeek.ts` | default `advanceToNextWeek` | Advances challenges whose start day is today to the next week (new bingo task). Each challenge runs in its own try/catch (`advanceChallenge`), so one failure is logged and the rest still advance. Whenever the start day arrives and the challenge is not playing afterwards — it goes or stays `INACTIVE`, or stays `PENDING` because week 1 is not ready — `addIdleWeek` increments `challenges.idle_weeks`. |
| `expireElapsedChallenges.ts` | default `expireElapsedChallenges` | Moves a challenge to `FINISHING` once its duration has elapsed. Everything is counted in **Sydney calendar days** (`sydneyDayNumber`): the first start day on or after `activated_at` (falling back to `created_at`), plus `duration` weeks, plus `idle_weeks` **capped at `duration`**. A challenge paid late, or one that sat idle, still gets its full number of played weeks; the cap means a challenge can last at most twice its length, so one whose week 1 is never set up still ends instead of staying live forever (which would also block its organizer from deleting their account). |
| `moveFinishingChallenges.ts` | default `moveFinishingChallenges` | Promotes challenges from `FINISHING` to `FINISH` once they've sat in `FINISHING` longer than `FINISHING_GRACE_HOURS` (constant in `constants/challenges.ts`; previously a `process.env` read). |
| `notification.ts` | `sendNotificationForWeighIn`, `sendAutoRolloverReminder`, `sendChallengeCompletionMessage` | Weigh-in + auto-rollover reminders (scheduled); the completion message is invoked outside the scheduler (by `advanceToNextWeek`, when a challenge hits its final week, and by `finishChallenge`, when a host ends a started challenge early). All three post through `postSystemMessage`; the job owns only its selection query and its copy. `sendNotificationForWeighIn` filters challenges itself against the raw `getWeightTrackingCategoryIds` set rather than calling `postWeighInPromptIfDue` per challenge — `Array.filter` cannot await, and the set is fetched once for the whole sweep. `sendAutoRolloverReminder` goes only to a challenge that is in the middle of being played: status `ACTIVE`, `starting_day_of_week` equal to tomorrow (`getDayOfWeek(1)`), an `InProgress` bingo task, and that task's `week_number` below `duration` (so another week remains). `PENDING` and `INACTIVE` challenges are never reminded — neither has a week in play, so "rolls into a new week" would be untrue; a `PENDING` challenge in particular has not started, and its start weekday coming up tomorrow is its first week, not a rollover. Message copy: `WEIGH_IN_PROMPT` (imported), the module-local `AUTO_ROLLOVER_REMINDER`, and `COMPLETION_MESSAGES` (three variants, picked at random). |

Three jobs are also exposed as manual triggers — `POST /api/test/advance-to-next-week`,
`/api/test/send-notification-for-weigh-in`, `/api/test/calculate-points`. They live in
`routes/test.route.ts` and are mounted **only when `NODE_ENV ∈ {development, stage}`**; production
never mounts them. They stay unauthenticated where mounted — see `docs/api.md`.

## Middleware (`src/middleware`)
| File | Exports | Logic |
|---|---|---|
| `auth.ts` | `authMiddleware`, `validateRefreshToken` | Verifies the JWT Bearer, loads the user onto `req.user`; `validateRefreshToken` guards the refresh endpoint. `req.user` never carries `password` or `fcm_token`. |
| `permissionHandler.ts` | `requireUserRole(roles)`, `requireParticipantRole(roles)`, `requireMember` | `requireParticipantRole` loads the caller's participant row for `:challenge_id` and checks organizer/participant role. `requireMember` requires that row to have status `joined` or `finished`; it gates the play endpoints. Both catch their own errors (a malformed challenge id becomes a 400, not an unhandled rejection). |
| `requestValidator.ts` | default `requestValidator` | Wraps `express-joi-validation` — `.body()`/`.query()` validators from `schemas/`. |
| `upload.ts` | `upload` | `multer` memory storage for avatar, chat and blog images: 15 MB limit, `image/*` only. A non-image is refused with a 400 `AppError`; an oversized file raises a `MulterError`, which `errorHandler` turns into **413** with a readable message (any other `MulterError` → 400) instead of the sanitized 500. |
| `rateLimiter.ts` | `rateLimiter` | Global `express-rate-limit`; skips `/api/blog/media/*` (see `docs/features/blog.md`). |
| `errorHandler.ts` / `notFoundHandler.ts` | `errorHandler`, `notFoundHandler` | Central error → JSON envelope; 404 fallback. Joi errors (`isJoi`) become a 400 with per-field `details`. Everything else takes `AppError.statusCode` (default 500). **All 5xx log `method` + `originalUrl` + message + stack to `console.error`** — the 5xx *response* body is deliberately sanitized to `'Internal Server Error'` outside `development`, so the log is the only record of the cause; without it, a prod-only failure costs a deploy cycle to diagnose. Non-5xx responses keep their real message; `development` additionally returns the stack. |

## Utils (`src/utils`)
| File | Exports |
|---|---|
| `error.ts` | `AppError` (wraps an Error + statusCode; used everywhere via `next()`). |
| `jwt.ts` | `generateToken(id)`, `generateRefreshToken(id)`. |
| `awards.ts` | `hasAward`, `addAward`, `removeAward`, `getAwardDisplayName`, `isBingoWinner`, `isBingoComplete`, `hasWeightlossAward` — award-array helpers over `AwardType`. |
| `date.ts` | `getDayOfWeek(offset)`, `getTodayDayOfWeek()` — `DayOfWeek` from a day offset (server-local). |
| `ranking.ts` | `buildTopRanking(...)` — leaderboard ordering. |
| `random.ts` | `shuffleArray(array)` (board card ordering, `Math.random`); `generateCode(length=8)` — **exactly `length` chars** drawn with `crypto.randomInt` from the 32-symbol `CODE_ALPHABET` (`2-9`, `A-Z` minus `I`/`O`). Used for invitation codes (8) and verification codes (6). |
| `displayName.ts` | `generateUniqueDisplayName(...)` — collision-free display name. |

## Database models (`src/database/models`)
Sequelize model classes (`User`, `Challenge`, `Participant`, `Payment`, `BingoCard`, `BingoTask`,
`Progress`, `Measure`, `Message`, `PricingTierGrant`, `PricingTierGrantUser`, `BlogPost`, `ChallengeCategory`,
`VerificationCode`). Each defines
its `init()` schema (snake_case columns) mirroring the matching `@healthbingo/domain` `*Attributes`.
**Associations are declared centrally in `models/index.ts`** (not inside each class), which also wires
the Sequelize instance. Documented columns/relationships: see `docs/data-model.md`.

## Schemas (`src/schemas`)
13 Joi schema modules (`auth`, `user`, `challenge`, `bingoCard`, `bingoTask`, `blog`, `measure`, `message`,
`participant`, `progress`, `pricingTier`, `payment`, `challengeCategory`) re-exported by
`schemas/index.ts`; applied through `requestValidator` in the route files.

## Routes (`src/routes`)
`routes/index.ts` mounts each domain router under `/api/*`, defines `/health`, and mounts
`test.route.ts` at `/test` only when its module-local `testRoutesEnabled` is true:
`['development','stage'].includes(process.env['NODE_ENV'] ?? '')`. It reads `process.env` directly
rather than `env.nodeEnv` because that field's `|| 'development'` fallback would make an **unset**
`NODE_ENV` fail *open*; `?? ''` maps both unset and empty to `''`, which is outside the allowlist.
This is the one place outside `config/env.ts` that touches `process.env`. The bare `import '../config'`
at the top exists solely for its side effect — it guarantees `dotenv.config()` has populated
`process.env` before the flag is evaluated at module load. `test.route.ts` wraps the three job triggers
with a local `runJob` helper that awaits the job and returns `{ status:'OK', timestamp }`.
`challenge.route/` is a directory: `index.ts` registers the top-level challenge routes plus
nested `admin`, `bingoTask`, `measure`, `message`, `participant`, `progress` sub-routers (broad
`:challenge_id` patterns registered last). Auth routes live in `auth.route.ts` (renamed from
`auth.routes.ts` 2026-08-05 — it was the one file breaking the `*.route.ts` suffix rule). Admin-only routes are
gated with `requireUserRole([Role.ADMIN])`.

## Scripts
`dev` (ts-node-dev), `build` (`tsc` + copy-assets), `start` (`node dist/index.js`),
`check` (`tsc --noEmit`), `lint` / `lint:fix`, `db:migrate` / `db:seed` / `db:reset` (sequelize-cli).

## Other
- `assets/` ported; `scripts/copy-assets.js` copies them into `dist/` during build.

## Dependents
`apps/admin` and `apps/mobile` consume this API over REST.
