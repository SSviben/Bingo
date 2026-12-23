# Module: shared packages (`packages/*`)

Workspace-internal packages under `packages/`, consumed by the apps. Backend/admin/web link them
through npm workspaces; **mobile is workspace-excluded and consumes them via `file:` deps** (so it
must be re-installed when a package changes, and the package's `prepare` build must have produced
`dist/`).

| Package | Kind | Build | Consumed by |
|---|---|---|---|
| `@healthbingo/domain` | Domain model: types, enums, domain constants (awards, payment plans, Apple IAP IDs) | tsc → `dist` (has runtime enums + const maps) | backend, admin, web, mobile |
| `@healthbingo/tsconfig` | TS config presets (`base`/`node`/`react`) | none (JSON) | backend, admin, `packages/domain`, `packages/utils` |
| `@healthbingo/eslint-config` | ESLint configs (`./node` legacy, `./react` flat) | none | backend, admin |
| `@healthbingo/utils` | Framework-agnostic helpers (currency, dates) | tsc → `dist` | admin, mobile |

## `@healthbingo/domain`
Single source of truth for the domain **model** — shapes, enums, and the domain *constants* that
define domain entities. Seeded from the backend's former `src/interfaces/*`. The name is "domain"
(not "types") because it ships runtime values: it exports **enums** (`ChallengeStatus`, `Role`,
`BingoTaskStatus`, …) and `const` maps, so it is a **built** package (not type-only).

What counts as a domain constant (belongs here) vs. an app constant (stays local): only constants
that are pure domain data *and* shared by more than one app live here. App config/secrets (API
URLs, Stripe keys, client IDs), UI/platform tokens (colours, fonts, screen names), and backend-only
plumbing (Stripe webhook event types) stay in their app.

Domain constant modules:
- `awards.ts` — `AwardTypes`/`AwardTypesList`/`AwardDescriptions`/`AwardPoints` and the derived
  `AwardType` (formerly `backend/src/constants/awards.ts`). `AwardType` is *derived from* the
  `AwardTypes` const via `typeof`, so the const and the type cannot be separated.
- `plan.ts` — `PaymentPlans` (the plan catalogue: price, limits, features), the `PaymentPlan`
  interface, and the **canonical** Apple IAP product-ID defaults (`APPLE_PRODUCT_IDS` keyed by
  `CategoryPlan`, `APPLE_UPGRADE_PRODUCT_ID`). Backend layers env overrides on top (see below);
  mobile imports the same canonical strings so the two stay in sync. The package stays
  dependency-free — it holds the literal defaults only, no `process.env`.

- **File naming:** one flat module per domain, no suffix (`bingoCard.ts`, `challenge.ts`, `user.ts`,
  `awards.ts`, `plan.ts`, …). The old backend `*.interface.ts` suffix was dropped here because these
  files hold enums and `const` maps, not only interfaces; `index.ts` is the barrel re-exporting every module.
- Consumers import from the package **root** (`@healthbingo/domain`) only — never deep paths — so the
  internal module names are free to change without rippling into the apps.

- Backend exposes the package through a single barrel, `src/interfaces/index.ts` (plus the
  re-export shims `src/constants/awards.ts` and `src/constants/plan.ts`); all backend modules import
  domain types from `../interfaces` and the plan/award constants from `../constants/*`.
- `src/constants/plan.ts` re-exports `PaymentPlans` from the package unchanged and rebuilds
  `APPLE_PRODUCT_IDS`/`APPLE_UPGRADE_PRODUCT_ID` by applying `APPLE_IAP_*_ID` env overrides on top
  of the package defaults — preserving the backend's pre-existing env-override behaviour.
- The backend-only `AuthRequest` (extends `express.Request`) is defined in that barrel
  (`apps/backend/src/interfaces/index.ts`) — the shared package must not depend on Express.

### `@healthbingo/domain` — file-level reference (`packages/domain/src/`)
Every module is a flat, suffix-less file re-exported by `index.ts`; consumers import from the root
only. `*CreationAttributes` = `Omit<*Attributes, 'id' | 'created_at' | 'updated_at'>` (shape sent to
create a row). `*UpdateAttributes` = `Partial<…>` of the same. `*Response` = the client-safe shape
returned by the API (secrets/internal fields stripped). Only the non-obvious specifics are called out.

| File | Exports | Notes / code logic |
|---|---|---|
| `index.ts` | `export *` from all 18 modules | The single barrel. No logic. |
| `common.ts` | `IBase`, `ApiResponse<T extends IBase>`, `PaginationParams`, `PaginatedResponse<T>`, `BaseFilters`, `TransactionOptions`, `JwtPayload` | Imports `Role` from `./user`. `IBase` = `{ id?: string; [key: string]: unknown }` — the generic base every entity extends. `JwtPayload` = `{ id, email, role }` (token contents). **`AuthRequest` is deliberately NOT here** — it needs Express, which this package must not depend on. |
| `user.ts` | enums `AuthProvider` (email/google/apple/facebook), `Role` (admin/user); `UserAttributes`, `UserCreationAttributes`, `UserResponse` | `UserAttributes` holds `password?` + `fcm_token?` + `activated` + the optional `marketing_consent?` / `marketing_consent_at?` (optional so creation paths that never set them — social sign-in — typecheck); `UserResponse` **omits `password`/`fcm_token`** (client-safe) and carries the same two optional consent fields, because it types `req.user` and the profile responses. |
| `challenge.ts` | enums `CategoryPlan` (free/premium/pro), `CardSize` (SMALL=16/MEDIUM=20/LARGE=24, **numeric** = cell count), `ChallengeStatus` (active/inactive/finish/finishing/pending/unpaid), `DayOfWeek`; `ChallengeAttributes`, `Creation`, `Update`, `Response` | Imports `UserAttributes`. `Response` nests trimmed `organizer` `{id,first_name,last_name}` + `category` `{id,name,description}`; strips `payment_intent_id`/`promo_code`. `ChallengeAttributes.pricing_tier` type-imports `PricingTier`. |
| `challengeCategory.ts` | `ChallengeCategoryAttributes`, `Creation` | `is_premium` gates premium-only categories; `tracks_weight` marks categories that log weigh-ins (backend branches on it instead of a hardcoded id — `docs/data-model.md`); optional `image`/`color`. |
| `bingoCard.ts` | enum `BingoCardType` (default/custom); `BingoCardAttributes`, `Creation` | Card **template** (not a played board): `category_ids: string[]`, `created_by`, `font_color`/`font_name`. |
| `bingoTask.ts` | enum `BingoTaskStatus` (Finished/InProgress/Ready/NotReady — snake_case values); `BingoTaskAttributes`, `Creation`, `Update` | One task = a week's board: `card_ids: string[]`, `week_number`, `challenge_id`, `status`. |
| `participant.ts` | enums `ParticipantStatus` (joined/left/rejected/pending/banned/finished), `ParticipantRole` (organizer/participant); `ParticipantAttributes`, `Creation`, `Update`, `Response` | Imports `ChallengeAttributes`. Carries scoreboard fields `points`, `wild_cards`, `locked`, `is_organizer`. `Response = Attributes`. |
| `progress.ts` | `ProgressAttributes`, `Creation`, `Update` | Imports `AwardType`. Per-user per-task progress: `current_progress: string[]` (completed cell ids), `points_earned`, `awards?: AwardType[]`. `Update` additionally omits `user_id`/`bingo_task_id` (immutable keys). |
| `measure.ts` | `MeasureAttributes`, `Creation` | A logged measurement (e.g. weigh-in): `week_number`, `type`, `value`, optional derived `loss`. |
| `message.ts` | `MessageAttributes`, `Creation`, `Response` | Challenge chat message: `content`, optional `image_url`, `sent_by`, `sent_time`. |
| `payment.ts` | `PaymentAttributes`, `Creation`, `Response`, `CreatePaymentIntentRequest`, `CreatePaymentIntentResponse` | Imports `IBase` (used as `metadata` type). `Response` strips internal `metadata`. Intent request/response model the Stripe client-secret handshake. |
| `blogPost.ts` | `BlogPostAttributes`, `BlogPostCreationAttributes` | The `blog_posts` row. See `docs/features/blog.md`. |
| `pricingTier.ts` | enum `PricingTier` (standard/discounted/complimentary); const `GRANTABLE_PRICING_TIERS`; `PricedItem`, `TierPricing`; `PricingTierGrantAttributes`, `Creation`, `PricingTierGrantUser`, `PricingTierGrantUserAttributes` | Type-imports `CategoryPlan`. `TierPricing` is the `GET /api/payment/pricing` payload. See `docs/features/pricing-tiers.md`. |
| `planPrice.ts` | enum `Currency`; `DEFAULT_CURRENCY`, `LOCAL_CURRENCY_HEADER`, `currencyForCountry`, `PLAN_PRICES`, `UPGRADE_PRICES` | Imports `CategoryPlan`, `PricingTier`. Every price, in **cents**, by currency → tier → plan (upgrades: currency → tier). See `docs/features/pricing-tiers.md` § *Currency*. |
| `verificationCode.ts` | enum `VerificationCodeType` (password_reset/account_activation); `VerificationCodeAttributes`, `Creation`, `Response` | OTP row: `code`, `type`, `expires_at`, `used`. |
| `email.ts` | `EmailOptions`, `InvitationEmailData`, `VerificationEmailData` | Nodemailer payloads. `EmailOptions.attachments` = `{filename?,path?,cid?}[]`. `VerificationEmailData.type` mirrors `VerificationCodeType`. |
| `firebase.ts` | `FirebaseConfig`, `NotificationPayload`, `TopicMessage`, `TokenMessage`, `MulticastMessage`, `FirestoreQueryCondition`, `FirebaseUserData`, `FirebaseAuthResponse` | FCM/Firestore shapes. `FirestoreQueryCondition.operator` is the full Firestore operator union (`==`,`in`,`array-contains`,…). |
| `awards.ts` | `AwardTypes` (const map, 5 keys), derived `AwardType`, `AwardTypesList`, `AwardDescriptions`, `AwardPoints` | `AwardType` is `(typeof AwardTypes)[keyof typeof AwardTypes]` — **type derived from the const**, so the two are inseparable. `AwardPoints`: Bingo Winner 2, Bingo Complete 1, Weightloss Any 1, Highest Weightloss 2, Streak 1. |
| `plan.ts` | `APPLE_PRODUCT_IDS`, `APPLE_UPGRADE_PRODUCT_ID`, `APPLE_DISCOUNTED_PRODUCT_IDS`, `APPLE_DISCOUNTED_UPGRADE_PRODUCT_ID`, `PaymentPlan`, `PaymentPlans` | Imports `CategoryPlan`, and the USD standard prices from `planPrice.ts`. `PaymentPlans` catalogue: Free 2wk / 3 players; Premium 12wk / 10; Pro 16wk / 20 (Pro adds weight tracking + badges). `APPLE_PRODUCT_IDS` are the **canonical** IAP defaults; backend layers `APPLE_IAP_*_ID` env overrides on top. |

> **Admin cannot import runtime values from this package.** Vite does not convert the linked CommonJS
> `dist`, so a named value import passes `tsc` but fails `vite build` ("not exported by …"). Types are
> fine.

## `@healthbingo/tsconfig`
`base.json` (safe common options) → `node.json` (strict, `module`/`moduleResolution: node16`) and
`react.json` (admin, Vite/bundler). The presets otherwise mirror each app's prior options; the one
deliberate change is `node.json` moving to `node16` module resolution (from the deprecated `node10`) to
clear the `tsc` deprecation that was blocking a clean `npm ci` — this is what requires the backend job
scheduler's dynamic `import('node-cron')`. Web keeps Astro's preset; mobile keeps the React Native preset.

**`node.json` consumers: `apps/backend`, `packages/domain`, `packages/utils`.** All three reduce to
`extends` + `outDir`/`rootDir` + `include`/`exclude`; nothing else is set locally. The two packages
inlined a weaker copy of the options until 2026-08-05 — adopting the preset added eleven strictness
flags they had been missing (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
`noUnusedLocals`/`Parameters`, `noImplicitReturns`/`This`/`Override`,
`noPropertyAccessFromIndexSignature`, `allowUnreachableCode: false`, `allowUnusedLabels: false`) and
both still compiled clean, so no source changed. Each package declares `@healthbingo/tsconfig` as a
devDependency — workspace hoisting would resolve it anyway, but the declaration is what makes the
dependency real. **Add compiler options to the preset, not to a consumer**, or this drift returns.

## `@healthbingo/eslint-config`
Two entry points because the apps straddle an ESLint major:
- `./node` — ESLint 8 **legacy** config (backend). Backend's `.eslintrc.js` extends it.
- `./react` — ESLint 9 **flat** config (admin). Admin's `eslint.config.js` re-exports it.
Plugins remain the consuming apps' own deps (resolved via workspace hoisting). Mobile stays on
`@react-native` and does not use this package.

`./node` rule notes:
- Indentation is enforced by the **core `indent`** rule only (`2` spaces, `SwitchCase: 1` so `case`
  bodies sit one level in). The deprecated `@typescript-eslint/indent` was removed — running both
  produced conflicting, unfixable errors on TS generics and `switch` statements.
- `@typescript-eslint/no-unused-vars` ignores `^_`-prefixed args, vars, and caught errors, so the
  codebase's underscore convention for intentionally-unused bindings (`_next`, `password: _`) passes.
- `@typescript-eslint/no-explicit-any` is a **warning** here (it is an **error** in `./react`).

## `@healthbingo/utils`
Pure, dependency-free helpers: `formatCurrency`/`formatNumber`/`formatPercent` (default `en-AU`),
and `DAYS_OF_WEEK`/`getDayOfWeekIndex`/`formatCountdown`. Mobile's `src/utils/date.utils.ts`
re-exports the pure day/countdown helpers from here (its `moment-timezone` functions stay local).
Admin may adopt `formatCurrency` for its inline revenue formatting.

### `@healthbingo/utils` — file-level reference (`packages/utils/src/`)
| File | Exports | Notes / code logic |
|---|---|---|
| `currency.ts` | `formatCurrency(amount, currency='AUD', locale='en-AU')`, `formatNumber(value, locale='en-AU')`, `formatPercent(value, fractionDigits=1, locale='en-AU')` | Thin `Intl.NumberFormat` wrappers. `formatPercent` takes a **ratio** (`0.15 → "15.0%"`). No division — callers pass already-scaled amounts (contrast admin `Revenue.tsx`, which divides cents by 100 itself). |
| `datetime.ts` | `DAYS_OF_WEEK` (const, **sunday-first**), `getDayOfWeekIndex(day)`, `formatCountdown(days, hours, minutes, seconds)` | `getDayOfWeekIndex` is case-insensitive and returns **-1** for an invalid name. `formatCountdown` drops leading zero units (shows `d h m` when days>0, down to `s`). Zero deps — no `moment`; mobile keeps its timezone-aware helpers local and re-exports these. |
| `index.ts` | `export *` from `currency`, `datetime` | Barrel. |

## Adding a new shared package
1. `packages/<name>/package.json` with name `@healthbingo/<name>`, `private: true`.
2. If it ships runtime code, give it a `build` (tsc → `dist`) and a `prepare` script (so `file:`
   consumers like mobile build it on install). Type/JSON-only packages need no build.
3. Add it to the consuming app's `dependencies` (`"*"` for workspace apps; `file:../../packages/<name>`
   for mobile).
