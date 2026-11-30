# Feature: Pricing tiers (replaced promo codes)

Admins control what each organizer pays for a paid challenge by granting a **pricing tier** for a
period of time — to one or more selected users, or to all users (a sale). The organizer never enters
anything in the app. This replaced promo codes on both platforms on 2026-11-30.

> **Verification status.** Typecheck and lint pass for backend, admin and mobile, and the price /
> product-matching functions were exercised by a throwaway script. **Not yet done:** migration `035`
> has not been run against any database, and nothing has been exercised against a live backend,
> Stripe, StoreKit, a browser or a device. `[UNKNOWN — needs verification]` until that happens.

## Why

Promo codes could not ship on iOS: unlocking Premium/Pro with a code and no App Store transaction
was rejected under App Store Guideline 3.1.1 (submission `1.2.0 (15)`), so from 2026-09-16 redemption
was Android-only and iOS had no discount mechanism. Tiers stay inside the guideline:

- a **discounted** organizer still pays through the App Store, at a lower-priced product;
- a **complimentary** organizer enters nothing in the app — access is granted from the admin side.

## The three tiers

| Tier | Premium | Pro | Upgrade Premium→Pro | How the organizer pays |
|---|---|---|---|---|
| `standard` (default) | $24.99 | $34.99 | $9.99 iOS / $10.00 Android | Apple IAP / Stripe |
| `discounted` | $12.99 | $17.99 | $4.99 iOS / $5.00 Android | Apple IAP (separate products) / Stripe |
| `complimentary` | free | free | free | No payment; server activates |

`standard` is never stored — it is what a user has when no grant applies. The Android upgrade price is
the difference between the tier's two plan prices; on iOS it is the price of the upgrade product. The
Free plan is unaffected.

## Grants

A tier is never a permanent flag on the user. It is a **grant**: a tier, a target (a list of selected
users, or all users), a start and an optional end.

- **Sale period:** all users, `discounted`, 15 days.
- **A group for a month:** several selected users, `discounted`, 30 days — one grant.
- **Permanent comped account:** one user, `complimentary`, no end date.

**Effective tier** (`resolvePricingTier`): take every grant whose target includes the user (listed,
or all-users) and whose window contains now (`starts_at <= now`, `ends_at` null or `> now`);
`complimentary` wins over `discounted`, which wins over `standard`. Most favourable wins, so a sale
never downgrades a comped user and overlapping grants need no priority field. Nothing runs when a
grant ends — the user simply stops matching it.

**When it is evaluated: at the moment of payment, for the organizer.** A challenge created during a
sale but paid after it costs the standard price. A paid challenge is never affected by a grant
starting or ending.

## Data model

Migration `035-create-pricing-tier-grants.js` creates two tables and one column (full column list in
`docs/data-model.md`):

- **`pricing_tier_grants`** — `applies_to_all`, `tier` (enum `discounted`/`complimentary`),
  `starts_at`, `ends_at` (nullable), `note`, `created_by` (nullable, `SET NULL` on admin deletion).
- **`pricing_tier_grant_users`** — `(grant_id, user_id)` composite key, both cascade-delete, indexed
  on `user_id`. It is a join table rather than an array column because the hot query is "which grants
  apply to this user", run on every price lookup and payment, and it gives foreign keys so a deleted
  user drops out by cascade.
- **`challenges.pricing_tier`** (nullable string) — the tier the challenge was last priced at; final
  once the challenge is paid. `NULL` for Free-plan and pre-`035` challenges. Written at creation, on
  every PaymentIntent re-pricing, on Apple verify (from the product bought) and on complimentary
  activation. Shown in the admin Challenges table.

A complimentary activation writes **no `payments` row**, so revenue endpoints never count it. A
discounted purchase writes its normal row with the discounted amount.

## Shared package (`packages/domain/src`)

- `pricingTier.ts` — `PricingTier` enum; `GRANTABLE_PRICING_TIERS` (the two storable tiers, used by
  the Sequelize enum and the Joi schema); `PricedItem` (`price` in cents + optional
  `apple_product_id`); `TierPricing` (`tier`, `currency`, `plans` keyed by `CategoryPlan`, `upgrade`)
  — the shape of `GET /api/payment/pricing`; grant attribute types.
- `plan.ts` — added `DISCOUNTED_PLAN_PRICES` (premium 1299, pro 1799), `APPLE_DISCOUNTED_PRODUCT_IDS`
  and `APPLE_DISCOUNTED_UPGRADE_PRODUCT_ID`.
- `challenge.ts` — `ChallengeAttributes.pricing_tier`.
- `promo.ts` was deleted.

## Backend (`apps/backend/src`)

### `services/pricingTier.service.ts`
Pure pricing logic plus the one DB-backed resolver.
- `resolvePricingTier(userId, at = now)` — calls `getActiveGrantTiers` and applies the
  most-favourable rule above.
- `getPlanPrice(planId, tier)` — cents. `0` for `complimentary` and for unknown plans; the
  `DISCOUNTED_PLAN_PRICES` entry for `discounted` (falling back to the catalogue price, which is what
  keeps the Free plan at 0); otherwise the `PaymentPlans` price.
- `getUpgradePrice(tier)` — Pro price minus Premium price for that tier.
- `buildTierPricing(tier)` — the `TierPricing` payload. Apple product IDs come from
  `constants/plan.ts`: the standard set, the discounted set, or none for `complimentary` (so a
  comped iOS client has nothing to buy).
- `matchApplePurchase(purchases, plan)` — finds the receipt entry to honour. It builds the pricing
  for `standard` and `discounted` and looks first for either **upgrade** product, then for either
  tier's product for the challenge's plan (upgrade-first is the pre-existing precedence). Returns the
  purchase, whether it is an upgrade, the tier, and the amount to record. It does **not** consult the
  organizer's current tier — see *Edge cases*.
- `PRICING_CURRENCY` — `'USD'`.

### `services/database.service/pricingTierGrant.service.ts`
- `getActiveGrantTiers(userId, at)` — two queries: the user's `grant_id`s from the join table, then
  grants inside the window that are all-users **or** in that id list. Returns their tiers.
- `listGrants`, `getGrantById` — include `users` (`id`, `email`, `first_name`, `last_name`).
- `createGrant(grant, userIds)` / `updateGrant(id, changes, userIds?)` — each runs in one
  transaction; `updateGrant` replaces the whole user list when `userIds` is given.
- `deleteGrant`, `countUsersByIds` (used to reject unknown user IDs).

### `services/paymentIntent.service.ts`
- `replacePaymentIntent(challenge, planId, amount)` — mints a PaymentIntent and cancels the
  challenge's previous one (a failed cancel is logged, not fatal). Shared with `repricePlanChange`.
- `syncPaymentIntent(challenge)` — the pay-time evaluation for Stripe. Resolves the organizer's tier
  and price; returns a 409 error if nothing is owed; otherwise returns the existing intent when it is
  already `succeeded`/`processing` or already at the right amount, and only then replaces it, writing
  the new `payment_intent_id` and `pricing_tier` to the challenge.

### `services/challengePlan.service.ts`
`repricePlanChange` now prices the new plan at the organizer's tier and reuses
`replacePaymentIntent`. For a complimentary organizer it mints nothing and leaves the old intent in
place; `syncPaymentIntent` corrects a stale intent if the organizer ever has to pay.

### Controllers and routes
- `controllers/pricing.controller.ts`
  - `getPricing` — `GET /api/payment/pricing`: `buildTierPricing` for the caller's tier.
  - `activateComplimentary` — `POST /api/payment/complimentary` (`challenge_id`, `action`). Organizer
    only (403); requires the organizer's tier to be `complimentary` (403). `purchase` requires
    `UNPAID`, writes `pricing_tier` and calls `activateChallengeAfterPayment`. `upgrade` requires a
    paid Premium challenge, sets the plan to Pro and calls `notifyChallengeUpdated` — the same two
    steps as `confirmChallengePlanUpgrade`.
- `controllers/pricingTier.controller.ts` + `routes/pricingTier.route.ts` (`/api/pricing-tier`, all
  admin) — `getPricingTierGrants`, `createPricingTierGrant` (dedupes `user_ids`, rejects unknown IDs,
  `ends_at = starts_at + duration_days × 24 h` or null), `updatePricingTierGrant` (rejects `user_ids`
  on an all-users grant and an `ends_at` not after `starts_at`), `deletePricingTierGrant` (only
  before `starts_at`).
- `controllers/challenge.controller.ts`
  - `createChallenge` resolves the tier for paid plans and prices the PaymentIntent with it. **When
    the price is 0 no intent is created and the challenge is created `ACTIVE`/`PENDING` directly**,
    exactly like a Free-plan challenge — so a complimentary organizer's challenge is live as soon as
    it is created, with no client involvement.
  - `upgradeChallengeToPro` prices the upgrade intent by tier and returns 409 when nothing is owed.
- `controllers/payment.controller.ts`
  - `getClientSecret` accepts `challenge_id` (new clients) or `payment_intent_id` (old clients). When
    it resolves to an `UNPAID` challenge organized by the caller it runs `syncPaymentIntent`;
    otherwise it falls back to the plain intent lookup.
  - `verifyApplePayment` uses `matchApplePurchase`, records the matched amount and, for a purchase,
    writes the matched tier to `challenges.pricing_tier`.
- `schemas/pricingTier.schema.ts`, `schemas/payment.schema.ts` (`getClientSecretSchema` now requires
  one of the two ids; `complimentarySchema`).
- `constants/plan.ts` + `config/env.ts` — discounted product IDs with optional env overrides
  `APPLE_IAP_PREMIUM_DISCOUNTED_ID`, `APPLE_IAP_PRO_DISCOUNTED_ID`, `APPLE_IAP_UPGRADE_DISCOUNTED_ID`.
- Models `PricingTierGrant`, `PricingTierGrantUser`; association
  `PricingTierGrant.belongsToMany(User, { as: 'users' })` in `database/models/index.ts`.

Endpoint list and auth: `docs/api.md`.

## Admin (`apps/admin/src`)

- `pages/PricingTiers.tsx` (`/pricingtiers`, sidebar "Pricing Tiers") — table of grants: target
  ("All users", one email, or "N users" that expands to the list), tier, start, end, note, status.
  Actions by status: **Edit users** (selected-users grants not yet ended), **End now** (active —
  `PATCH` with `ends_at = now`), **Delete** (scheduled).
- `components/GrantFormModal.tsx` — create form (tier, selected users / all users, optional start,
  duration in days or "No end date", note) and, when given a `grant`, an edit-users-only form.
  Creating a complimentary grant for all users asks for an explicit `confirm`.
- `components/UserPicker.tsx` — multi-select: a 300 ms debounced search against `GET /api/user`
  (20 results), a checkbox list, and removable chips for the selection.
- `hooks/usePricingTiers.ts` — TanStack Query: one `useQuery` for the list and three mutations that
  invalidate it. Also exports `grantStatus(grant)` → `scheduled` / `active` / `ended`, derived from
  the window on the client.
- `services/pricingTierService.ts`, `types/pricingTier.ts`.
- `pages/ChallengeManagement.tsx` — new "Pricing Tier" column next to the legacy "Promo Code" one.

## Mobile (`apps/mobile/src`)

- `services/payment.service.ts` — `getPricing()` (undefined on failure), `getClientSecret(challengeId)`
  (now returns `{ client_secret, payment_intent_id }`), `activateComplimentary(challengeId, action)`.
- `config/index.ts` — `STANDARD_PRICING` (a `TierPricing` built from the domain constants, used when
  the pricing request fails), `APPLE_IAP_PLAN_BY_PRODUCT_ID` and `APPLE_IAP_UPGRADE_PRODUCT_IDS`
  (standard **and** discounted, for restore). The old `APPLE_IAP_PRODUCT_IDS` /
  `APPLE_IAP_UPGRADE_PRODUCT_ID` exports are gone: purchase screens take product IDs from the server.
- `hooks/usePricing.ts`
  - `usePricing(enabled)` — fetches the caller's `TierPricing` on mount, and again whenever
    `enabled` flips true (the modals pass `visible`, so each opening re-reads the tier). `undefined`
    while loading; `STANDARD_PRICING` if the request fails.
  - `usePlanPrice(planId, catalogPrice, enabled)` / `useUpgradePrice(enabled)` — wrap `usePricing`
    and `useApplePrices` and return `{ pricing, isComplimentary, sku, priceLabel, isPricePending }`.
    `priceLabel` is `"…"` while pricing is loading, `undefined` for a complimentary item (**no price
    is rendered at all**), otherwise StoreKit's label on iOS or `"$12.99 USD"` from the server price.
    `sku` is iOS-only.
- `screens/create-challenge/ChoosePlan.tsx` — asks StoreKit for the server-chosen SKUs; paid cards
  show `"…"` until pricing arrives and hide the price (`PriceCard` `hidePrice`) for a complimentary
  user.
- `screens/create-challenge/PayChallenge.tsx`, `components/play-challenge/PaymentModal.tsx` — promo
  field and branches removed. `handlePayNow`: complimentary → `activateComplimentary(…, 'purchase')`;
  iOS → Apple IAP with the server-chosen SKU; Android → `getClientSecret(challenge.id)` immediately
  before presenting the sheet, then `confirmPayment` with the returned `payment_intent_id`. The
  button reads "Activate Challenge" / "Activate" for a complimentary organizer and stays in its
  loading state until pricing has loaded.
- `components/play-challenge/UpgradeToProModal.tsx` — `useUpgradePrice(visible)`; complimentary →
  `activateComplimentary(…, 'upgrade')` with the price tag and the "pay only the difference" note
  hidden.
- `hooks/useRestorePurchases.ts` — matches pending transactions against both tiers' product IDs.
- Deleted: `components/common/PromoCodeField.tsx`, `hooks/usePromoCode.ts`,
  `services/promo.service.ts`.

## Promo code removal

All promo code was deleted from backend, admin, mobile and the shared package, and `/api/promo/*` no
longer exists. **Kept in the database:** the `promos` table and `challenges.promo_code`, with no drop
migration — they are the only record of which challenges were activated by a code, and the admin
Challenges table still shows the column. Dropping them is a separate decision.
`utils/random.ts` `generateCode` stays; invitation and email verification codes use it.

## Edge cases

- **A user who signs up during an all-users grant gets it.** `applies_to_all` stores no list and is
  checked at lookup time. To limit a grant to today's users, create a selected-users grant.
- **Removing a user from a grant** takes effect at their next price lookup or payment. Paid
  challenges are untouched.
- **A deleted user** drops out of every grant by cascade. A selected-users grant left with no users
  applies to nobody and shows "0 users"; it is never converted to all-users.
- **A grant cannot be switched** between all-users and selected-users; create a new one.
- **Apple verify accepts either tier's product regardless of the organizer's current tier.** A
  purchase made in the last minute of a sale and verified after it ends is a real payment and must
  activate the challenge. The consequence is that a tampered client could buy the discounted product
  without holding a grant; it still pays Apple, so this is accepted.
- **Old app versions.** `GET /api/payment/plans` is unchanged, so old builds keep working. An old iOS
  build keeps buying the standard products, so a discounted user on it pays full price. An old
  Android build is charged the correct tier price (the server prices the intent) but displays the
  catalogue price. Promo redemption on an old Android build now gets a 404.
- **Codes already handed out stop working** when this is deployed. See *Open questions*.
- **Sale ends while a challenge is unpaid.** The price returns to standard at the next payment
  attempt. There is no countdown or struck-through price.
- **All-users complimentary during an App Review.** A reviewer would find no purchase flow and may
  reject the build for IAPs they cannot locate. Do not run one while a build is in review.
- **The discounted Apple products must exist and be approved before a `discounted` grant is
  created.** Until then StoreKit returns no product for those IDs and a discounted iOS organizer
  cannot pay (the price stays `"…"`, then falls back to the USD figure, and purchase fails).
- **Durations are exact:** "15 days" is 15 × 24 hours from the start, stored in UTC.
- **No usage limit.** Within its window a grant covers every challenge the user creates.
- **Not race-safe at the window edge.** Tier resolution and the write that follows are separate
  steps; a payment started in the final moment of a grant is priced by whichever side of the boundary
  the resolution happened on.

## Client decisions (confirmed 2026-11-30)

The client confirmed the proposal as sent: the admin-assigned tier approach and the names
Standard / Discounted / Complimentary; the discounted prices ($12.99 / $17.99 / $4.99); limiting a
tier by **duration** (no cap on the number of challenges); and replacing promo codes with tiers on
Android as well as iOS.

## Open questions

1. **Promo code cut-off.** Are there distributed codes not yet redeemed? If so, convert the holders
   to a complimentary grant before deploying.
2. **Discounted Apple products.** The IDs
   `com.healthbingo.app.challenge.{premium,pro,upgrade_pro}_discounted` are this repo's proposal and
   the products do not exist yet. Who creates them in App Store Connect is
   `[UNKNOWN — needs verification]`. Their display names should stay neutral ("Premium Challenge"),
   since the purchase sheet shows them.
3. **Complimentary wording on iOS** — "Activate Challenge" / "Activate" with no price shown was not
   part of what the client reviewed; confirm before submitting for review.
4. **Apple offer codes** as a future iOS alternative — `[UNKNOWN — needs verification]` whether they
   cover this app's consumable products and work in the StoreKit 1 mode the app runs in.
