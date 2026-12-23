# Feature: Pricing tiers

Admins control what each organizer pays for a paid challenge by granting a **pricing tier** for a
period of time — to one or more selected users, or to all users (a sale). The organizer never enters
anything in the app. It is the only discount mechanism, on both platforms.

> **Verification status.** Typecheck and lint pass for backend, admin and mobile, and the price /
> receipt-matching functions were exercised by a throwaway script. **Not yet done:** migrations `035`
> and `036` have not been run against any database, and nothing has been exercised against a live
> backend, Stripe, StoreKit, a browser or a device. `[UNKNOWN — needs verification]` until then.

## Why

Anything the organizer enters in the app to unlock Premium/Pro without an App Store transaction —
a code, a link, a QR — violates App Store Guideline 3.1.1; submission `1.2.0 (15)` was rejected for
exactly that. A $0 App Store product gated behind a custom code was considered and rejected as a
likely repeat rejection. Tiers stay inside the guideline:

- a **discounted** organizer still pays through the App Store, at a lower-priced product;
- a **complimentary** organizer enters nothing in the app — access is granted from the admin side.

## The three tiers

| Tier | Currency | Premium | Pro | Upgrade Premium→Pro (Android) | How the organizer pays |
|---|---|---|---|---|---|
| `standard` (default) | AUD | $24.99 | $34.99 | $9.99 | Apple IAP / Stripe |
| | USD | $15.99 | $21.99 | $5.99 | |
| `discounted` | AUD | $12.99 | $17.99 | $4.99 | Apple IAP (separate products) / Stripe |
| | USD | $7.99 | $10.99 | $2.99 | |
| `complimentary` | any | free | free | free | No payment; server activates |

These are the Stripe (Android) prices. iOS charges whatever each product costs in App Store Connect,
so a price change must be made in both places.

`standard` is never stored — it is what a user has when no grant applies. The Android upgrade price
has its own list (`UPGRADE_PRICES`), because it is one cent less than Pro minus Premium; on iOS it is
the price of the upgrade product. The Free plan is unaffected.

## Currency

Android users pay in the currency of their **profile country**: `AU` → AUD, every other or missing
country → USD (`currencyForCountry`). Prices are a fixed list per currency (`PLAN_PRICES`, `UPGRADE_PRICES`), not a
conversion, so they stay round and do not move with exchange rates. To add a currency: add it to the
`Currency` enum, `COUNTRY_CURRENCIES`, `PLAN_PRICES` and `UPGRADE_PRICES` in
`packages/domain/src/planPrice.ts`. The
app labels every price `$<amount> <code>`, so a currency with another symbol also needs
`serverPriceLabel`, `PriceCard` and the admin's `formatMoney` changed.

**Only app versions that ask for it get local currency.** The app sends the `X-Local-Currency: 1`
header (`LOCAL_CURRENCY_HEADER`) from `apiFetch` and `createChallenge`; `requestCurrency(req)`
(`apps/backend/src/utils/currency.ts`) returns USD when it is absent. Older versions print "USD"
after every amount, so charging them AUD would show the wrong currency.

- The currency is decided per request, like the tier: `syncPaymentIntent` replaces an unpaid
  challenge's intent when its amount **or** currency no longer matches.
- A user can change their profile country to get the other price list. Accepted: the two lists are
  of similar value.
- Apple rows in `payments` are recorded at the USD list price, because the receipt does not say what
  the buyer was charged. App Store Connect has the exact iOS revenue.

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

**Promo label** (`resolvePricingOffer`): when the effective tier is `discounted`, the `note` of the
user's active discounted grant is shown to them above the price on the Premium and Pro cards
("Black Friday Offer"). The admin types it once on the grant; a new campaign needs no app change.
Rules:

- Only a `discounted` effective tier carries a label. A `complimentary` user sees no price, so no
  label, and a complimentary grant's note stays internal.
- With several active discounted grants, the one with the latest `starts_at` that has a non-blank
  note supplies the label. No note on any of them → no label.
- It follows the grant window: the label is gone at the first price lookup after the grant ends.
- The note is therefore **user-visible text** on discounted grants. Editing it in the admin changes
  the label at each user's next price lookup; clearing it removes the label.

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

- `planPrice.ts` — `Currency` enum, `DEFAULT_CURRENCY` (USD), `LOCAL_CURRENCY_HEADER`,
  `currencyForCountry(country)` (trims and upper-cases; unknown → USD), `PLAN_PRICES`
  (currency → tier → plan, in cents) and `UPGRADE_PRICES` (currency → tier, in cents), the only place
  prices are written.
- `pricingTier.ts` — `PricingTier` enum; `GRANTABLE_PRICING_TIERS` (the two storable tiers, used by
  the Sequelize enum and the Joi schema); `PricedItem` (`price` in cents + optional
  `apple_product_id`); `TierPricing` (`tier`, `currency`, `plans` keyed by `CategoryPlan`, `upgrade`,
  optional `promo_label`) — the shape of `GET /api/payment/pricing`; grant attribute types.
- `plan.ts` — `APPLE_DISCOUNTED_PRODUCT_IDS` and `APPLE_DISCOUNTED_UPGRADE_PRODUCT_ID`. The
  `PaymentPlans` catalogue takes its prices from the USD standard list.
- `challenge.ts` — `ChallengeAttributes.pricing_tier`.

## Backend (`apps/backend/src`)

### `services/pricingTier.service.ts`
Pure pricing logic plus the one DB-backed resolver.
- `resolvePricingOffer(userId, at = now)` — calls `getActiveGrants` and applies the most-favourable
  rule above; returns `{ tier, promoLabel? }`. `promoLabel` is set only for `discounted`: the grants
  arrive newest-start first, so the first trimmed non-empty `note` is the label.
- `resolvePricingTier(userId, at = now)` — the `tier` of `resolvePricingOffer`; what every payment
  path uses.
- `getPlanPrice(planId, tier, currency)` — cents, from `PLAN_PRICES`. `0` for `complimentary`, the
  Free plan and unknown plans.
- `getUpgradePrice(tier, currency)` — cents, from `UPGRADE_PRICES`. `0` for `complimentary`.
- `buildTierPricing(tier, currency, promoLabel?)` — the `TierPricing` payload; `promo_label` is included only
  when a label is passed. Apple product IDs come from
  `constants/plan.ts`: the standard set, the discounted set, or none for `complimentary` (so a
  comped iOS client has nothing to buy).
- `listApplePurchaseMatches(purchases, plan)` — every receipt entry that is one of this app's
  products for the challenge's plan (either tier's plan product, or either upgrade product), each
  with whether it is an upgrade, its tier and the amount to record. Entries are deduplicated by
  `transaction_id`, because Apple can list one transaction in both `in_app` and
  `latest_receipt_info`. Which entry is honoured is decided by `applePurchase.service.ts`
  (`docs/features/challenge-payments.md` § *Choosing the receipt entry*). It does **not** consult the
  organizer's current tier — see *Edge cases*.

### `services/database.service/pricingTierGrant.service.ts`
- `getActiveGrants(userId, at)` — two queries: the user's `grant_id`s from the join table, then
  grants inside the window that are all-users **or** in that id list. Returns `{ tier, note }` per
  grant, ordered by `starts_at` descending.
- `listGrants`, `getGrantById` — include `users` (`id`, `email`, `first_name`, `last_name`).
- `createGrant(grant, userIds)` / `updateGrant(id, changes, userIds?)` — each runs in one
  transaction; `updateGrant` replaces the whole user list when `userIds` is given.
- `deleteGrant`, `countUsersByIds` (used to reject unknown user IDs).

### `services/paymentIntent.service.ts`
- `mintPaymentIntent(challenge, planId, amount, currency)` — creates a PaymentIntent; shared with
  `repricePlanChange`.
- `cancelPaymentIntentQuietly(id)` — cancels an intent; a failure is logged, not thrown.
- `syncPaymentIntent(challenge, currency)` — the pay-time evaluation for Stripe. Resolves the organizer's tier
  and price and returns a 409 error if nothing is owed. It returns the existing intent when that is
  `succeeded`/`processing`, or when it has the right amount and currency and is not `canceled`. Otherwise it
  replaces it in an order that can never leave the challenge on a dead intent: mint the new one, then
  `swapChallengePaymentIntent` (an `UPDATE … WHERE payment_intent_id = <the one we read>`), and only
  then cancel the old one. If the swap matches no row, another request replaced the intent first: the
  intent just minted is cancelled and the challenge's current one is returned, so two simultaneous
  requests cannot each hand out a payable intent.

### `services/challengePlan.service.ts`
`repricePlanChange` prices the new plan at the organizer's tier in the request's currency and mints the new intent with
`mintPaymentIntent`. It does not cancel the old one: `updateChallenge` cancels it only after the new
id has been saved. For a complimentary organizer it mints nothing and leaves the old intent in place;
`syncPaymentIntent` corrects a stale intent if the organizer ever has to pay.

### Controllers and routes
- `controllers/pricing.controller.ts`
  - `getPricing` — `GET /api/payment/pricing`: `buildTierPricing` for the caller's tier and promo
    label (`resolvePricingOffer`).
  - `activateComplimentary` — `POST /api/payment/complimentary` (`challenge_id`, `action`). Organizer
    only (403); requires the organizer's tier to be `complimentary` (403). `purchase` requires
    `UNPAID`, writes `pricing_tier` and calls `activateChallengeAfterPayment`. `upgrade` requires a
    paid Premium challenge, sets the plan to Pro and calls `notifyChallengeUpdated` — the same two
    steps as `confirmChallengePlanUpgrade`.
- `controllers/pricingTier.controller.ts` + `routes/pricingTier.route.ts` (`/api/pricing-tier`, all
  admin) — `getPricingTierGrants`, `createPricingTierGrant` (dedupes `user_ids`, rejects unknown IDs,
  `ends_at = starts_at + duration_days × 24 h` or null, rejects a `starts_at` more than five minutes
  in the past), `updatePricingTierGrant` (rejects `user_ids` on an all-users grant and an `ends_at`
  not after `starts_at`; `end_now: true` ends the grant at the **server's** clock and is refused with a clear 400 on a grant
  that has not started),
  `deletePricingTierGrant` (only before `starts_at`).
- `controllers/challenge.controller.ts`
  - `createChallenge` resolves the tier for paid plans and prices the PaymentIntent with it. **When
    the price is 0 no intent is created and the challenge is created `ACTIVE`/`PENDING` directly**,
    exactly like a Free-plan challenge — so a complimentary organizer's challenge is live as soon as
    it is created, with no client involvement.
  - `upgradeChallengeToPro` prices the upgrade intent by tier and returns 409 when nothing is owed.
- `controllers/payment.controller.ts`
  - `getClientSecret` accepts `challenge_id` (new clients) or `payment_intent_id` (old clients). When
    it resolves to an `UNPAID` challenge organized by the caller it runs `syncPaymentIntent`.
    Otherwise it returns the plain intent only when the intent belongs to a challenge the caller
    organizes, and 403 in every other case.
  - `verifyApplePayment` picks the receipt entry with `selectApplePurchase`, records the matched
    amount and, for a purchase, writes the matched tier to `challenges.pricing_tier`.
- `schemas/pricingTier.schema.ts`, `schemas/payment.schema.ts` (`getClientSecretSchema` now requires
  one of the two ids; `complimentarySchema`).
- `constants/plan.ts` + `config/env.ts` — discounted product IDs with optional env overrides
  `APPLE_IAP_PREMIUM_DISCOUNTED_ID`, `APPLE_IAP_PRO_DISCOUNTED_ID`, `APPLE_IAP_UPGRADE_DISCOUNTED_ID`.
- Models `PricingTierGrant`, `PricingTierGrantUser`; association
  `PricingTierGrant.belongsToMany(User, { as: 'users' })` in `database/models/index.ts`.

Endpoint list and auth: `docs/api.md`.

## Admin (`apps/admin/src`)

**Wording.** The dashboard calls a grant an **offer** ("Create Offer", "Edit Offer") and the `note`
field **Offer Name**. Code, the API and backend error messages keep `grant` and `note`.

- `pages/PricingTiers.tsx` (`/pricingtiers`, sidebar "Pricing Tiers") — table of grants: target
  ("All users", one email, or "N users" that expands to the list), tier, start, end, note, status.
  Actions by status: **Edit** (any grant not yet ended), **End now** (active —
  `PATCH` with `end_now: true`, so the end time is the server's), **Delete** (scheduled). A failed
  action shows in a banner that the next action clears. The page keeps a `now` state refreshed every
  30 s and passes it to `grantStatus`, so a badge and its actions change when a grant starts or ends
  even though the refetched list is identical and would not re-render the table by itself.
- `components/GrantFormModal.tsx` — create form (tier, selected users / all users, optional start,
  duration in days or "No end date", note; the discounted option reads "about half price" because the
  amounts differ per currency) and, when given a `grant`, an edit form with only the
  user list (selected-users grants) and the note, both seeded from the grant. Saving an edit sends
  `note` always (trimmed; empty clears it) and `user_ids` only for a selected-users grant, because
  the API rejects `user_ids` on an all-users grant. A hint under the note follows the selected tier: shown in the app for `discounted`, internal only
  for `complimentary`.
  The duration is kept as text and validated on submit (a whole number, 1 or more), and a start in
  the past is refused. Creating a complimentary grant for all users asks for an explicit `confirm`.
- `components/UserPicker.tsx` — multi-select: a 300 ms debounced search against
  `GET /api/user?role=user` (20 results; admin accounts are excluded because a grant on one has no
  effect), a checkbox list, and removable chips for the selection. Enter in the search box is
  swallowed so it cannot submit the surrounding form.
- `hooks/usePricingTiers.ts` — TanStack Query: one `useQuery` for the list (refetched every 60 s so
  statuses move as time passes) and three mutations that invalidate it. Also exports `grantStatus(grant, now)` → `scheduled` / `active` / `ended`, derived from
  the window on the client.
- `services/pricingTierService.ts`, `types/pricingTier.ts`.
- `pages/ChallengeManagement.tsx` — "Pricing Tier" column, next to the "Promo Code" column that
  shows the legacy `challenges.promo_code` value.

## Mobile (`apps/mobile/src`)

- `services/payment.service.ts` — `getPricing()` (undefined on failure), `getClientSecret(challengeId)`
  (returns `{ client_secret, payment_intent_id, currency }`; the currency is passed to Google Pay), `activateComplimentary(challengeId, action)`.
- `config/index.ts` — `APPLE_IAP_PLAN_BY_PRODUCT_ID` and `APPLE_IAP_UPGRADE_PRODUCT_IDS`
  (standard **and** discounted, for restore). Purchase screens never read product IDs from here;
  they take them from the server.
- `hooks/usePricing.ts`
  - `usePricing(enabled)` — returns `{ pricing, failed, reload }`. It fetches the caller's
    `TierPricing` on mount, whenever `enabled` flips true (the modals pass `visible`, so each opening
    re-reads the tier) and whenever `reload()` is called. A failed request is retried twice (after
    1 s and 3 s). **There is no fallback to standard prices:** if all three attempts fail, `pricing`
    stays `undefined` and `failed` becomes true. Guessing the tier would sell a discounted or
    complimentary iOS organizer the full-price product.
  - `usePlanPrice(planId, catalogPrice, enabled)` / `useUpgradePrice(enabled)` — wrap `usePricing`
    and `useApplePrices` and return `{ pricing, pricingFailed, reloadPricing, isComplimentary, sku,
    priceLabel, isPricePending }`. `priceLabel` is `"…"` while pricing is loading, `undefined` for a
    complimentary item or after a failure (**no price is rendered at all**), otherwise StoreKit's
    label on iOS or `"$12.99 AUD"` from the server's price and currency (`serverPriceLabel`). `sku` is iOS-only.
- `screens/create-challenge/ChoosePlan.tsx` — asks StoreKit for the server-chosen SKUs; paid cards
  show `"…"` until pricing arrives and hide the price (`PriceCard` `hidePrice`) for a complimentary
  user or when pricing could not be loaded. After a failure a "Prices could not be loaded. Tap to try
  again." line under the title calls `reload`. Paid cards receive `pricing.promo_label` as
  `promoLabel`.
- `components/create-challenge/PriceCard.tsx` — the header is a row: title on the left, and on the
  right a column holding the optional promo label above the price. The label is a one-line
  uppercase pink pill, truncated with an ellipsis when it is wider than the space beside the title;
  it is not rendered when `promoLabel` is empty or the price is hidden.
- `screens/create-challenge/PayChallenge.tsx`, `components/play-challenge/PaymentModal.tsx` —
  `handlePayNow`: complimentary → `activateComplimentary(…, 'purchase')`;
  iOS → Apple IAP with the server-chosen SKU; Android → `getClientSecret(challenge.id)` immediately
  before presenting the sheet, then `confirmPayment` with the returned `payment_intent_id`. The
  button reads "Activate Challenge" / "Activate" for a complimentary organizer, stays in its loading
  state until pricing has loaded, and becomes "Try Again" (calling `reloadPricing`) if pricing could
  not be loaded. A rejected activation or a missing intent also calls `reloadPricing`, so a tier that
  changed while the screen was open is picked up. `PayChallenge` keeps an `isPaid` flag set on
  success, which swaps "Pay Now" for "Start Challenge" until the user leaves the flow.
- `components/play-challenge/UpgradeToProModal.tsx` — `useUpgradePrice(visible)`; complimentary →
  `activateComplimentary(…, 'upgrade')` with the price tag and the "pay only the difference" note
  hidden. A rejected complimentary upgrade calls `reloadPricing`, so a grant that ended while the
  dialog was open is replaced by the real price.
- `hooks/useRestorePurchases.ts` — matches pending transactions against both tiers' product IDs.

## Legacy promo data

The `promos` table (migration `021`) and the `challenges.promo_code` column are still in the database
and nothing writes them. They record the codes that were issued and which challenges a code
activated; the admin Challenges table shows the column. Codes minted before 2026-08-04 are 8–13
characters, later ones exactly 12. Dropping both is a separate decision.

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
  without holding a grant; it still pays Apple, so this is accepted. What is **not** accepted is
  crossing plans: an upgrade product only counts on a paid Premium challenge, and a plan product only
  on an unpaid challenge of that plan.
- **Old app versions.** `GET /api/payment/plans` is unchanged, so old builds keep working. An old iOS
  build keeps buying the standard products, so a discounted user on it pays full price. An old
  Android build is charged the correct tier price (the server prices the intent) but displays the
  catalogue price. An old Android build that still shows a promo code field gets a 404 on redeem.
- **Codes already handed out stop working** when this is deployed. See *Open questions*.
- **Sale ends while a challenge is unpaid.** The price returns to standard at the next payment
  attempt. There is no countdown or struck-through price.
- **The promo label is only on the plan cards.** The pay screen, the payment dialog and the upgrade
  dialog show the discounted price without it. App versions that predate the label ignore
  `promo_label`.
- **All-users complimentary during an App Review.** A reviewer would find no purchase flow and may
  reject the build for IAPs they cannot locate. Do not run one while a build is in review.
- **The discounted Apple products must exist and be approved before a `discounted` grant is
  created.** Until then StoreKit returns no product for those IDs and a discounted iOS organizer
  cannot pay (the price stays `"…"`, then falls back to the server's price, and purchase fails).
- **Durations are exact:** "15 days" is 15 × 24 hours from the start, stored in UTC.
- **No usage limit.** Within its window a grant covers every challenge the user creates.
- **Not exact at the window edge.** Tier resolution and the write that follows are separate steps;
  a payment started in the final moment of a grant is priced by whichever side of the boundary the
  resolution happened on.
- **Apple product ID env overrides.** The backend can override all six product IDs by env var; the
  mobile restore-purchase mapping uses the package defaults. If a deployment sets an override,
  restore will not recognise that product.

## Client decisions (confirmed 2026-11-30)

The client confirmed the proposal as sent: the admin-assigned tier approach and the names
Standard / Discounted / Complimentary; limiting a
tier by **duration** (no cap on the number of challenges); and replacing promo codes with tiers on
Android as well as iOS.

On 2026-12-23 the client set the prices in *The three tiers* (lower than before, to favour adoption)
and chose AUD for Australian users and USD for everyone else.

## Open questions

1. **Promo code cut-off.** Are there distributed codes not yet redeemed? If so, convert the holders
   to a complimentary grant before deploying.
2. **Discounted Apple products.** Being created in App Store Connect as
   `com.healthbingo.app.challenge.premium_2`, `….pro_2` and `….upgrade_pro_2`. App Store Connect
   never releases the ID of a deleted product (`….premium_discounted` was lost that way on
   2026-12-16): **never delete a product to correct it; edit it.** Display names stay neutral
   ("Premium Challenge"), since the purchase sheet shows them.
3. **Complimentary wording on iOS** — "Activate Challenge" / "Activate" with no price shown was not
   part of what the client reviewed; confirm before submitting for review.
4. **Apple offer codes** as a future iOS alternative — `[UNKNOWN — needs verification]` whether they
   cover this app's consumable products and work in the StoreKit 1 mode the app runs in.
