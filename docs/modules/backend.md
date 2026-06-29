# Module: backend (`@healthbingo/backend`)

Express + TypeScript + Sequelize REST API. Path: `apps/backend`. Node 20.16.0.

## Responsibilities
- Single source of truth for all domain data (PostgreSQL via Sequelize).
- Auth (email/password + Google + Apple), JWT issuance, account verification.
- Challenge lifecycle, bingo cards/tasks, participants, progress, measures, messages.
- Payments and revenue via Stripe.
- Push notifications + realtime chat data via Firebase/FCM.
- Media uploads via AWS S3.
- AI admin-chat assistant via OpenAI.
- Scheduled jobs (node-cron): week advancement, weigh-in reminders, points calculation.

## Structure (`src/`)
| Dir | Role |
|---|---|
| `index.ts` | App bootstrap: middleware, mounts `/api`, starts DB + job scheduler. |
| `config/` | Firebase admin service-account JSON (`*-firebase-adminsdk-*.json`). Env itself is loaded via `dotenv` in `index.ts`/`database/`, not here. |
| `constants/` | Shared constants. |
| `routes/` | HTTP route definitions (`*.route.ts`, plus `challenge.route/` directory). |
| `controllers/` | Request handlers (HTTP ↔ services). |
| `services/` | Business logic + external integrations (see below). |
| `database/` | Sequelize `models/`, `migrations/`, `seeders/`, `config.js`, setup `index.ts`. |
| `schemas/` | Joi validation schemas. |
| `interfaces/` | Single `index.ts` barrel: re-exports `@healthbingo/domain` and defines the backend-only `AuthRequest` (extends `express.Request`). All backend modules import domain types from `../interfaces`. |
| `constants/` | Re-export shims over `@healthbingo/domain`: `awards.ts` passes the award maps through; `plan.ts` re-exports `PaymentPlans` and rebuilds the Apple IAP product IDs by layering `APPLE_IAP_*_ID` env overrides on the package's canonical defaults. `payment.ts` holds the backend-only Stripe webhook `PAYMENT_EVENT_TYPES`. |
| `middleware/` | Auth, rate limiting, error/notFound handlers. |
| `jobs/` | node-cron jobs + scheduler. |
| `utils/` | Helpers. |
| `types/` | Ambient/3rd-party type decls (`adminChat.types.ts`, `toolbox-sdk-core.d.ts`). |

## Services (`src/services`)
`adminChat` (OpenAI), `appleAuth` (Sign in with Apple — multi-audience iOS/Android), `googleAuth`,
`email` (Nodemailer), `firebase`, `notification` (FCM), `s3` (AWS), `stripe`, and `database/`.
- `appleIap` — verifies App Store IAP receipts (`verifyAppleReceipt`; production endpoint with
  sandbox fallback on status `21007`); uses `APPLE_IAP_SHARED_SECRET`.
- `challengeActivation` — `activateChallengeAfterPayment`, the shared post-payment activation used
  by **both** the Stripe webhook and the Apple IAP verify endpoint (sets challenge ACTIVE/PENDING,
  starts the first bingo task, posts the weigh-in prompt for weight-loss Pro challenges).

## Jobs (`src/jobs`)
Five job modules, run once daily by `startJobScheduler()` (node-cron `0 0 * * *`, `Australia/Sydney`):
- `pointCalculator` — `calculatePoints` (also exports `calculatePointsForBingoTask`).
- `advanceToNextWeek` — advances active challenges to the next week.
- `expireElapsedChallenges` — expires challenges past their end date.
- `moveFinishingChallenges` — moves challenges into the `finishing` state.
- `notification` — `sendNotificationForWeighIn` + `sendAutoRolloverReminder` (the module also
  exports `sendChallengeCompletionMessage`, invoked outside the scheduler).

Only three are also exposed as manual triggers — `POST /api/test/advance-to-next-week`,
`/api/test/send-notification-for-weigh-in`, `/api/test/calculate-points` (see `docs/api.md`).

## Scripts
`dev` (ts-node-dev), `build` (`tsc` + copy-assets), `start` (`node dist/index.js`),
`check` (`tsc --noEmit`), `lint` / `lint:fix`, `db:migrate` / `db:seed` / `db:reset` (sequelize-cli).

## Other
- `assets/` ported; `scripts/copy-assets.js` copies them into `dist/` during build.
- `mcp-toolbox/` + `@toolbox-sdk/core` present — `[UNKNOWN — needs verification]` exact role.

## Dependents
`apps/admin` and `apps/mobile` consume this API over REST.
