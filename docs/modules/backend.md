# Module: backend (`@healthbingo/backend`)

Express + TypeScript + Sequelize REST API. Path: `apps/backend`. Node 24.13.1 (`engines` floor `>=22.9.0`).
Layering: `routes/ → controllers/ → services/ → database/models/`.

## Responsibilities
- Single source of truth for all domain data (PostgreSQL via Sequelize).
- Auth (email/password + Google + Apple), JWT issuance, account verification.
- Challenge lifecycle, bingo cards/tasks, participants, progress, measures, messages.
- Payments and revenue via Stripe + Apple IAP.
- Push notifications + realtime chat data via Firebase/FCM.
- Media uploads via AWS S3. AI admin-chat assistant via OpenAI.
- Scheduled jobs (node-cron): week advancement, weigh-in reminders, points calculation.

## Bootstrap (`src/index.ts`)
Imports the central `env` (`config/env.ts`, which calls `dotenv.config()`); builds the Express app: Helmet, CORS, compression, `express.json({limit:'10mb'})`
(with a raw-body carve-out so the Stripe webhook can verify signatures), Morgan logging, the global
`rateLimiter`, mounts all routes under `/api`, then `notFoundHandler` + `errorHandler`. On listen it
calls `setupDatabase()` (`database/index.ts`) and `startJobScheduler()` (`jobs/index.ts`).

## Structure (`src/`)
| Dir | Role |
|---|---|
| `config/` | Central env/config module. `env.ts` calls `dotenv.config()` then exports a typed `env` snapshot of every backend environment variable (with defaults applied), including `env.firebaseServiceAccount` — the Firebase admin `ServiceAccount` assembled from `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` (private-key `\n` escapes are un-escaped at runtime). `index.ts` re-exports `env`. All backend modules import config from here instead of reading `process.env` directly — the only exception is `database/config.js`, which `sequelize-cli` loads outside the TS build (its own `require('dotenv')`). |
| `routes/` | HTTP route definitions (`*.route.ts` + the `challenge.route/` sub-directory). |
| `controllers/` | Request handlers (HTTP ↔ services). |
| `services/` | Business logic + external integrations + `database.service/` data-access layer. |
| `database/` | Sequelize `models/`, `migrations/` (30), `seeders/` (3), `config.js`, setup `index.ts`. `index.ts` builds the Sequelize instance directly from the central `env` (`DATABASE_URL`; Postgres SSL enabled for every env except `development`). `config.js` is a **separate** plain-JS config consumed only by `sequelize-cli` (`.sequelizerc` → `config.js`), which runs in Node without TypeScript; it necessarily duplicates the same dialect/SSL settings. |
| `schemas/` | Joi validation schemas, applied via `requestValidator`. |
| `middleware/` | Auth, permissions, validation, upload, rate limiting, error/notFound handlers. |
| `jobs/` | node-cron jobs + scheduler. |
| `interfaces/` | Barrel re-exporting `@healthbingo/domain` + the backend-only `AuthRequest` (extends `express.Request`). All backend modules import domain types from `../interfaces`. |
| `constants/` | Backend-only constants + re-export shims over `@healthbingo/domain`: `awards.ts` passes award maps through; `plan.ts` re-exports `PaymentPlans` + rebuilds Apple IAP product IDs by layering `APPLE_IAP_*_ID` env overrides on package defaults; `payment.ts` holds the backend-only Stripe webhook `PAYMENT_EVENT_TYPES`; `challenges.ts` holds `FINISHING_GRACE_HOURS` (hours a challenge sits in `FINISHING` before `moveFinishingChallenges` promotes it to `FINISH`). |
| `utils/` | Pure helpers (see below). |
| `types/` | Ambient/3rd-party decls (`adminChat.types.ts`, `toolbox-sdk-core.d.ts`). |

## Controllers (`src/controllers`)
Each exported handler is `(req: AuthRequest, res, next?)`; validation is done upstream by Joi, errors
funnel to `next(new AppError(...))`.
| File | Exported handlers | Purpose |
|---|---|---|
| `auth.controller.ts` | `signup`, `signin`, `signinWithGoogle`, `signinWithApple`, `resendVerificationCode`, `verifyCode`, `refreshToken` | Email + social auth; issues JWT + refresh token; email verification / password-reset codes. |
| `user.controller.ts` | `checkDisplayName`, `getProfile`, `getAllUsers`, `searchUser`, `updateProfile`, `uploadImage`, `removeImage`, `getImageUrl`, `registerFCMToken`, `deleteUserById`, `deleteMyAccount`, `createAdmin` | Profile, S3 avatar upload/presign/remove, FCM token registration, admin creation, account deletion. |
| `challenge.controller.ts` | `getMyChallenges`, `getChallengeByInvitationCode`, `joinChallenge`, `rejectChallenge`, `createChallenge`, `getMyProfile`, `updateChallenge`, `finishChallenge`, `upgradeChallengeToPro`, `confirmChallengePlanUpgrade` | Core challenge lifecycle (see createChallenge logic below). Largest file (649 lines, split candidate — known-issues #7). |
| `adminChallenge.controller.ts` | `getAllChallengesAdmin`, `startNextWeek`, `deleteChallengeAdmin`, `updateChallengeStatus` | Admin-only challenge operations (mounted under `/challenge/admin`). |
| `bingoCard.controller.ts` | `getBingoCards`, `createBingoCard`, `deleteBingoCardById` | Bingo-card template CRUD. |
| `bingoTask.controller.ts` | `addBingoTask`, `showBingoTask` | Per-week board tasks. |
| `progress.controller.ts` | `startProgress`, `actionProgress`, `getProgress` | Player board progress; `actionProgress` marks/unmarks cells + sets completion. |
| `measure.controller.ts` | `measurement`, `getCurrentWeekMeasures`, `getHistory` | Weigh-in logging + history. |
| `message.controller.ts` | `sendMessage`, `getMessages` | Challenge chat (persist + fan-out via Firebase/FCM). |
| `participant.controller.ts` | `getParticipants`, `createParticipants`, `removeParticipant` | Participant management. |
| `leaderboard.controller.ts` | `getLeaderboard` | Ranked standings by week + measure type (uses `utils/ranking`). |
| `payment.controller.ts` | `getClientSecret`, `getPaymentPlans`, `confirmPayment`, `verifyApplePayment`, `paymentWebhook`, `getTotalRevenueController`, `getDailyRevenueController`, `getWeeklyRevenueController`, `getMonthlyRevenueController`, `getRevenueByDateRangeController` | Stripe intents + webhook, Apple IAP verify, revenue reporting. |
| `promo.controller.ts` | `generatePromoCode`, `validatePromoCodeController`, `getPromos`, `payWithPromoCode`, `deletePromo`, `togglePromoStatus`, `updatePromo` | Promo code lifecycle + promo-based free activation. |
| `challengeCategory.controller.ts` | `getChallengeCategories`, `createChallengeCategory` | Category catalogue. |
| `adminChat.controller.ts` | `sendAdminChatMessage` | Thin wrapper over `executeAdminChat` (OpenAI). |

**`createChallenge` logic (the central flow):** validates custom cards are not on the Free plan →
creates any custom `BingoCard`s → generates an invitation code → looks up category + `PaymentPlans`
entry → for paid plans creates a Stripe payment intent → derives status (FREE → ACTIVE if starting
today else PENDING; paid → UNPAID) → persists the challenge → pushes the organizer into the
participant list, emails the rest, creates participant rows (organizer JOINED, others PENDING) →
builds the week-1 `BingoTask` by shuffling default + custom card ids → for a specific weight-loss
category (**hardcoded UUID** — a magic value worth extracting) on an ACTIVE Pro challenge, posts the
"log your weight" system message + Firebase/FCM notification → responds with the challenge + Stripe
`client_secret`.

## Services — integrations (`src/services`)
| File | Exports | Purpose / logic |
|---|---|---|
| `adminChat.service.ts` | `executeAdminChat(messages)` | OpenAI chat loop for the admin assistant: builds tool definitions, runs the model, executes DB "tools" (counts/lists), and returns an answer or a structured follow-up. Orchestration only — its prompt/schema constants live in `adminChat.constants.ts` and its response normalisers in `adminChat.normalize.ts`. |
| `adminChat.constants.ts` | `DEFAULT_MODEL`, `MAX_TOOL_ITERATIONS`, `MAX_TOOL_OUTPUT_LENGTH`, `SYSTEM_PROMPT`, `STRUCTURED_RESPONSE_FORMAT` | Pure config/data for the admin assistant: model + loop/output limits, the joined system-prompt string, and the JSON-schema `response_format` that constrains the final structured answer. |
| `adminChat.normalize.ts` | `normalizeFollowUp`, `normalizeStructuredResponse` | Pure parsers that validate/shape the model's raw JSON into `AdminChatFollowUp` / `AdminChatResponse` (also humanises stray JSON answers into markdown); throw `AppError(502)` on malformed structured output. |
| `stripe.service.ts` | `stripeService` (class) | `createPaymentIntent`, `confirmPayment`, `getClientSecret`. |
| `email.service.ts` | `emailService` (class) | Nodemailer transporter + HTML templates: `sendEmail`, `sendInvitationEmail`, `sendVerificationEmail`, `verifyConnection` (private template/logo helpers). |
| `firebase.service.ts` | `firebaseService` (class) | Firebase Admin wrapper: auth (`verifyIdToken`, user CRUD, custom tokens), FCM (`sendToTopic`/`sendToToken`/`sendMulticast`, topic sub/unsub), Firestore doc CRUD + `queryDocuments`, RTDB writers `writeMessageNotification` / `writeChallengeUpdateNotification`, plus getters + `verifyConnection`. |
| `notification.service.ts` | `sendMessageNotification` | Composes + sends a chat push via `firebaseService`. |
| `googleAuth.service.ts` | `verifyGoogleToken(idToken)` | Verifies a Google ID token. |
| `appleAuth.service.ts` | `verifyAppleToken` | Verifies Sign in with Apple identity token (multi-audience iOS/Android). |
| `appleIap.service.ts` | `verifyAppleReceipt`, `getReceiptPurchases` | Verifies App Store IAP receipts (production endpoint, sandbox fallback on status `21007`); uses `APPLE_IAP_SHARED_SECRET`. |
| `challengeActivation.service.ts` | `activateChallengeAfterPayment` | Shared post-payment activation used by **both** the Stripe webhook and the Apple IAP verify endpoint: sets challenge ACTIVE/PENDING, starts the first bingo task, posts the weigh-in prompt for weight-loss Pro challenges. |
| `s3.service.ts` | `uploadImageToS3`, `getPresignedUrl`, `deleteImageFromS3`, `isS3Key`, `getUserWithPresignedImage`, `getUsersWithPresignedImages` | AWS S3 avatar storage + presigned-URL hydration helpers (generic over `{image?}`). |

## Services — data access (`src/services/database.service`)
Thin Sequelize query modules, re-exported by `database.service/index.ts`. Naming: `get*` (read),
`create*`/`update*`/`delete*` (write). Key non-obvious ones:
| File | Notable exports |
|---|---|
| `user.service.ts` | `getUserById`, `getUserByEmailAndRole`, `getUserByDisplayName`, `getUsers` (paged/sorted/searched via `GetUsersQueryParams`), `createUser`, `findOrCreateUser` (social login), `updateUser`, `deleteUser`. |
| `challenge.service.ts` | `getChallengeById`, `getChallengeByInvitationCode`, `getChallengesByStatuses`, `countLiveChallengesByOrganizer`, `getAllChallenges` (admin paging), `create/update/deleteChallenge`, `getChallengeByPaymentIntentId`. |
| `payment.service.ts` | `createPayment`, `getSucceededPaymentByPaymentIntentId`, and revenue aggregations `getTotalRevenue`/`getDailyRevenue`/`getWeeklyRevenue`/`getMonthlyRevenue`/`getRevenueByDateRange`/`getPaymentsByDateRange`. |
| `participants.service.ts` | `getParticipantByUserIdAndChallengeId` (used by `requireParticipantRole`), `getParticipantByEmailAndChallengeId`, `getParticipants`, `getParticipantById`, `updateParticipant`, `createParticipants`, `removeParticipantById`. |
| `progress.service.ts` | `getProgress`, `getMyProgress`, `getProgressesByBingoTask`, `createProgress`, `updateProgress`. |
| `bingoTask.service.ts` | `getCurrentBingoTask`, `getLatestBingoTask`, `getBingoTask`, `createBingoTask`, `updateBingoTask`. |
| `bingoCard.service.ts` | `createBingoCards`, `getBingoCards`, `getBingoCardsByIds`, `createBingoCard`, `deleteBingoCard`. |
| `measure.service.ts` | `createMeasure`, `getMeasures`, `getMeasuresByWeekNumber`, `getMeasuresByChallenge`. |
| `promo.service.ts` | `createPromo`, `getPromoByCode`, `getPromos`, `getPromoById`, `togglePromoDeleted`, `updatePromo`, `decrementPromoUsage`, `deletePromo`. |
| `message.service.ts` | `createMessage`, `getMessages`. |
| `challengeCategory.service.ts` | `getAllChallengeCategories`, `getChallengeCategoryById`, `createChallengeCategory`. |
| `verificationCode.service.ts` | `generateVerificationCode`, `verifyCode`. |

## Jobs (`src/jobs`)
`startJobScheduler()` (`index.ts`) is `async` and pulls in node-cron via a dynamic `await import('node-cron')` (required under the `node16` module resolution so the CommonJS `node-cron` interops cleanly), then registers `runDailyJobs` on `0 0 * * *`, `Australia/Sydney`. `runDailyJobs` runs the jobs sequentially inside one try/catch: `calculatePoints` → `advanceToNextWeek` → `expireElapsedChallenges` → `moveFinishingChallenges` → `sendNotificationForWeighIn` → `sendAutoRolloverReminder`.
| File | Export(s) | Logic |
|---|---|---|
| `pointCalculator.ts` | `calculatePoints`, `calculatePointsForBingoTask(bingoTask)` | `calculatePoints` runs only for ACTIVE challenges whose `starting_day_of_week` is today, on the current bingo task. Per task it computes **bingo-completion** points (first completer +3 = COMPLETE+WINNER, others +1 = COMPLETE), **weight-loss** points (Pro only; top %-loser +3 = HIGHEST+ANY, others +1 = ANY), and a **streak** bonus (+1 if the participant earned any award the previous week), then writes `participant.points` and `progress.awards`. **Note:** point values are hardcoded (3/1) rather than summed from the domain `AwardPoints` map; a stray `console.log` remains. |
| `advanceToNextWeek.ts` | default `advanceToNextWeek` | Advances active challenges to the next week (new bingo task). |
| `expireElapsedChallenges.ts` | default `expireElapsedChallenges` | Expires challenges past their end date. |
| `moveFinishingChallenges.ts` | default `moveFinishingChallenges` | Promotes challenges from `FINISHING` to `FINISH` once they've sat in `FINISHING` longer than `FINISHING_GRACE_HOURS` (constant in `constants/challenges.ts`; previously a `process.env` read). |
| `notification.ts` | `sendNotificationForWeighIn`, `sendAutoRolloverReminder`, `sendChallengeCompletionMessage` | Weigh-in + auto-rollover reminders (scheduled); the completion message is invoked outside the scheduler. |

Three jobs are also exposed as manual triggers — `POST /api/test/advance-to-next-week`,
`/api/test/send-notification-for-weigh-in`, `/api/test/calculate-points` (unguarded — known-issues #4).

## Middleware (`src/middleware`)
| File | Exports | Logic |
|---|---|---|
| `auth.ts` | `authMiddleware`, `validateRefreshToken` | Verifies the JWT Bearer, loads the user onto `req.user`; `validateRefreshToken` guards the refresh endpoint. |
| `permissionHandler.ts` | `requireUserRole(roles)`, `requireParticipantRole(roles)` | Role gate (renamed from `requireUserole`, 2026-07-01). `requireParticipantRole` loads the caller's participant row for `:challenge_id` and checks organizer/participant membership. |
| `requestValidator.ts` | default `requestValidator` | Wraps `express-joi-validation` — `.body()`/`.query()` validators from `schemas/`. |
| `upload.ts` | `upload` | `multer` config for avatar image uploads. |
| `rateLimiter.ts` | `rateLimiter` | Global `express-rate-limit`. |
| `errorHandler.ts` / `notFoundHandler.ts` | `errorHandler`, `notFoundHandler` | Central error → JSON envelope; 404 fallback. |

## Utils (`src/utils`)
| File | Exports |
|---|---|
| `error.ts` | `AppError` (wraps an Error + statusCode; used everywhere via `next()`). |
| `jwt.ts` | `generateToken(id)`, `generateRefreshToken(id)`. |
| `awards.ts` | `hasAward`, `addAward`, `removeAward`, `getAwardDisplayName`, `isBingoWinner`, `isBingoComplete`, `hasWeightlossAward` — award-array helpers over `AwardType`. |
| `date.ts` | `getDayOfWeek(offset)`, `getTodayDayOfWeek()` — `DayOfWeek` from a day offset (server-local). |
| `ranking.ts` | `buildTopRanking(...)` — leaderboard ordering. |
| `promo.ts` | `validatePromoCode(...)` — promo validity + usage checks. |
| `random.ts` | `shuffleArray(array)` (board card ordering), `generateCode(length=8)` (invitation/promo codes). |
| `displayName.ts` | `generateUniqueDisplayName(...)` — collision-free display name. |

## Database models (`src/database/models`)
Sequelize model classes (`User`, `Challenge`, `Participant`, `Payment`, `BingoCard`, `BingoTask`,
`Progress`, `Measure`, `Message`, `Promo`, `ChallengeCategory`, `VerificationCode`). Each defines
its `init()` schema (snake_case columns) mirroring the matching `@healthbingo/domain` `*Attributes`.
**Associations are declared centrally in `models/index.ts`** (not inside each class), which also wires
the Sequelize instance. Documented columns/relationships: see `docs/data-model.md`.

## Schemas (`src/schemas`)
13 Joi schema modules (`auth`, `user`, `challenge`, `bingoCard`, `bingoTask`, `measure`, `message`,
`participant`, `progress`, `promo`, `payment`, `challengeCategory`, `adminChat`) re-exported by
`schemas/index.ts`; applied through `requestValidator` in the route files.

## Routes (`src/routes`)
`routes/index.ts` mounts each domain router under `/api/*` and defines the unguarded `/test/*` job
triggers. `challenge.route/` is a directory: `index.ts` registers the top-level challenge routes plus
nested `admin`, `bingoTask`, `measure`, `message`, `participant`, `progress` sub-routers (broad
`:challenge_id` patterns registered last). Auth routes live in `auth.routes.ts`. Admin-only routes are
gated with `requireUserRole([Role.ADMIN])`.

## Scripts
`dev` (ts-node-dev), `build` (`tsc` + copy-assets), `start` (`node dist/index.js`),
`check` (`tsc --noEmit`), `lint` / `lint:fix`, `db:migrate` / `db:seed` / `db:reset` (sequelize-cli).

## Other
- `assets/` ported; `scripts/copy-assets.js` copies them into `dist/` during build.
- **`@toolbox-sdk/core` powers the admin-chat DB tools.** `adminChat.service.executeAdminChat`
  dynamically imports the (ESM-only) `ToolboxClient`, connects to a running **MCP-style toolbox server**
  at `TOOLBOX_URL`, and loads the `TOOLBOX_TOOLSET_NAME` toolset; each toolbox tool is exposed to OpenAI
  as a callable function, and the model's tool calls are executed against it (read-only DB queries like
  counts/lists). `types/toolbox-sdk-core.d.ts` declares the module. The toolbox server itself
  (`mcp-toolbox/` config) runs out-of-process. Requires env `TOOLBOX_URL` + `TOOLBOX_TOOLSET_NAME`.

## Dependents
`apps/admin` and `apps/mobile` consume this API over REST.
