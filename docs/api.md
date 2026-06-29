# API

The backend (`apps/backend`) exposes a REST API. All routes are mounted under **`/api`**
(`apps/backend/src/routes/index.ts`). Consumers: `apps/admin` and `apps/mobile`.

> This is the **route map** derived from `routes/index.ts` and the route modules. Request/response
> bodies, status codes, and auth requirements per endpoint are `[UNKNOWN — needs verification]`
> until each controller/schema is read. Backend-local API notes that existed in the source
> (`admin-challenge-api.md`, `bingo-card-api.md`, `payment-revenue-api.md`) were **not ported** —
> recreate per-endpoint contracts here as they are verified.

## Conventions
- Base path: `/api`
- Auth: JWT (`jsonwebtoken`), issued by `/api/auth/*`. Protected routes expect a bearer token
  (verified in `src/middleware`). `[verify]` exact header/scheme.
- Validation: Joi schemas (`src/schemas`) via `express-joi-validation`; failures should return 4xx
  with validation detail. `[verify]` exact error shape.
- Cross-cutting: Helmet, CORS (open `cors()`), compression, Morgan logging, global rate limiter.

## Route map

### System / test
| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | Liveness check → `{ status: 'OK', timestamp }`. |
| POST | `/api/test/advance-to-next-week` | Manually triggers the `advanceToNextWeek` job. |
| POST | `/api/test/send-notification-for-weigh-in` | Triggers weigh-in reminder job. |
| POST | `/api/test/calculate-points` | Triggers points calculation job. |

> The `/api/test/*` endpoints invoke scheduled jobs directly and are **unguarded** in the router.
> Flagged in `docs/known-issues.md`.

### Mounted routers
| Prefix | Router module | Domain |
|---|---|---|
| `/api/auth` | `auth.routes.ts` | Email/password, Google, Apple sign-in; JWT issuance; verification. |
| `/api/admin-chat` | `adminChat.route.ts` | OpenAI-backed admin chat assistant. |
| `/api/user` | `user.route.ts` | User profile/management. |
| `/api/promo` | `promo.route.ts` | Promo codes. |
| `/api/challenge-category` | `challengeCategory.route.ts` | Challenge categories. |
| `/api/bingo-card` | `bingoCard.route.ts` | Bingo card templates. |
| `/api/challenge` | `challenge.route/` | Challenge + sub-resources (see below). |
| `/api/payment` | `payment.route.ts` | Stripe + Apple IAP payments, revenue (see below). |

### `/api/payment` routes
| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/payment/confirm` | user | Confirm a Stripe payment (body: `confirmPaymentSchema`). |
| GET | `/api/payment/client-secret` | user | Stripe PaymentIntent client secret (query: `getClientSecretSchema`). |
| GET | `/api/payment/plans` | user | Available payment plans (served from `PaymentPlans` in `@healthbingo/domain`). |
| POST | `/api/payment/apple/verify` | user | **New** — verify an Apple IAP receipt and activate the challenge (body: `verifyApplePaymentSchema`). |
| POST | `/api/payment/webhook` | none | Stripe webhook (unauthenticated; verified via signature). |
| GET | `/api/payment/revenue/{total,daily,weekly,monthly,range}` | admin | Revenue reporting (`Role.ADMIN`). |

Both `/apple/verify` and the Stripe `charge.succeeded` webhook funnel into the shared
`challengeActivation.service` to activate a paid challenge once. See
`docs/features/challenge-payments.md`.

### `/api/challenge` sub-routes
The challenge router is a directory (`routes/challenge.route/`) composing sub-routers:
| Sub-module | Domain |
|---|---|
| `admin.route.ts` | Admin challenge operations. |
| `bingoTask.route.ts` | Tasks/cells within a challenge. |
| `measure.route.ts` | Measures (weigh-ins) for a challenge. |
| `message.route.ts` | Challenge chat messages. |
| `participant.route.ts` | Joining / participants. |
| `progress.route.ts` | Task progress. |
| `index.ts` | Composition + base challenge CRUD. |

[UNKNOWN — needs verification] Exact mount paths of each challenge sub-router, full method list,
and payloads. Read `routes/challenge.route/index.ts` and the controllers to complete this section
before adding or changing any challenge endpoint.
