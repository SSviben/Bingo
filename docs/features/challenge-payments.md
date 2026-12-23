# Feature: Challenge payments (Stripe + Apple IAP)

Paid challenges (Premium / Pro, and Premium→Pro upgrades) are purchased either via **Stripe**
(card) or **Apple In-App Purchase** on iOS. Both paths converge on one server-side activation step.

**What the organizer pays depends on their pricing tier** (`standard` / `discounted` /
`complimentary`), granted by an admin for a time window — see `docs/features/pricing-tiers.md`, which
owns the tier rules, the discounted Apple products, the pay-time re-pricing of the Stripe intent and
the payment-free complimentary path. This document describes the two payment rails themselves.

## Behavior

1. The mobile app fetches plans (`GET /api/payment/plans`) and lets the organizer pay.
2. **Stripe path:** client gets a PaymentIntent secret (`GET /api/payment/client-secret?challenge_id=`,
   which re-prices the intent to the organizer's current tier first), confirms
   (`POST /api/payment/confirm`, which activates the challenge at once when the intent has
   succeeded and the caller is its organizer); Stripe later calls `POST /api/payment/webhook`
   (`charge.succeeded`), which activates it if the confirm call never arrived. For a Premium→Pro
   upgrade the webhook reads the intent's metadata and completes the upgrade the same way, so an app
   that dies between the charge and `/upgrade/confirm` does not leave the organizer charged and
   still on Premium.
3. **Apple IAP path (iOS):** the app buys via `react-native-iap` (`apps/mobile/src/services/iap.service.ts`)
   and sends the receipt to `POST /api/payment/apple/verify`. **Every iOS purchase entry point uses
   this path, never Stripe** — App Store Guideline 3.1.1 requires IAP for all in-app digital-content
   purchases. Three call sites share `purchaseProduct`/`verifyApplePayment`:
   `screens/create-challenge/PayChallenge.tsx` (initial Premium/Pro purchase),
   `components/play-challenge/PaymentModal.tsx` (paying for an already-created `UNPAID` challenge —
   fixed 2026-09-01, previously always used Stripe here regardless of platform, which is what got a
   prior submission rejected under 3.1.1), and `components/play-challenge/UpgradeToProModal.tsx`
   (Premium→Pro upgrade). Stripe is Android-only for all three.
4. **Activation (shared):** the Stripe webhook, the Apple verify endpoint, **and complimentary
   activation** (`POST /api/payment/complimentary`) all call
   `activateChallengeAfterPayment` (`challengeActivation.service.ts`), which:
   - sets the challenge to `ACTIVE` (if it starts today) or `PENDING`,
   - starts the first bingo task (`BingoTaskStatus`),
   - for weight-loss **Pro** challenges, posts the weigh-in prompt message + notification —
     **on first activation only** (see *Idempotency* below).

## Changing the plan before paying
An `UNPAID` challenge can still have its plan corrected (`PATCH /api/challenge/:id` with `plan`),
because the organizer may have picked the wrong tier in the wizard. This is **not** a free upgrade
path: `repricePlanChange` (`services/challengePlan.service.ts`) mints a **new** PaymentIntent at the
new plan's price (at the organizer's pricing tier), points the challenge at it, and cancels the old
one, so the organizer cannot settle the *original* amount and activate on the *new* plan. Once paid, the plan is fixed and only `/upgrade` can move it. See
`docs/api.md` for the status codes.

## Revenue reporting
**Amounts are never added across currencies.** `revenue.service.ts` groups every sum by
`UPPER(currency)`: `total` and `range` return one `{ currency, revenue }` per currency, and `daily` /
`weekly` / `monthly` return one row per period **and** currency. The admin page lists each currency's
total and shows a currency selector for the chart and table once there is more than one.

The admin dashboard's revenue endpoints aggregate `payments` rows filtered to
`status: 'succeeded'` **and** `type IN REVENUE_PAYMENT_TYPES` — `charge.succeeded`,
`apple_iap.purchase`, `apple_iap.upgrade`. Two traps this encodes:
- **Stripe writes several rows per purchase** (`charge.succeeded`, `payment_intent.succeeded`,
  `charge.updated` — see `PAYMENT_EVENT_TYPES`). Counting more than one would multiply revenue, so
  only `charge.succeeded` represents the money.
- **Apple writes one row under its own type.** Filtering on `charge.succeeded` alone — the behaviour
  before 2026-08-05 — silently excluded **all** iOS revenue from total/daily/weekly/monthly/range and
  the payments list. Stripe upgrades were always counted (they arrive as `charge.succeeded`), so
  Apple upgrades count too, or the two platforms disagree.

Attribution runs through `payments.challenge_id` (migration `034`), written by both the Stripe webhook
and Apple verify. The previous `payment_intent` join resolved Stripe rows only, so every iOS payment
listed as `challenge: null`. Apple rows created **before** `034` cannot be recovered and stay null.

## Anti-fraud controls
- **Stripe webhook signatures.** `POST /api/payment/webhook` gets `express.raw` before the global
  `express.json()`, and `paymentWebhook` calls `stripeService.constructWebhookEvent` over those exact
  bytes. It **fails closed**: 400 on a bad or missing `stripe-signature`, 500 when
  `STRIPE_WEBHOOK_SECRET` is unset. Until 2026-08-05 there was no check at all, so a forged
  `charge.succeeded` naming a challenge's `payment_intent` activated it for free and injected an
  arbitrary `amount` into revenue.
- **Apple receipts are single-use per challenge**, and the organizer check (403) comes first. See
  *Choosing the receipt entry* below.
- **An upgrade confirm must be this challenge's upgrade.** `confirmChallengePlanUpgrade` requires the
  PaymentIntent's metadata to carry `upgrade: 'true'` and this `challenge_id` (both written by
  `upgradeChallengeToPro`), and refuses an `UNPAID` challenge. A succeeded intent alone proves
  nothing: the challenge's own purchase intent is also a succeeded intent.
- **Changing the start day never activates an unpaid challenge.** `updateChallenge`'s "starts today,
  so start the week now" branch runs only for `PENDING` / `ACTIVE` / `INACTIVE` challenges.

> **Deploy requirement:** `STRIPE_WEBHOOK_SECRET` must be set on `backend-stage` and `backend-prod`
> (Stripe dashboard → Developers → Webhooks → *Signing secret*, `whsec_…`). Without it every webhook
> 500s and **no Stripe payment can activate a challenge**. Apple IAP is unaffected.

## Choosing the receipt entry (`applePurchase.service.ts`)
A StoreKit receipt lists every consumable transaction the device has not finished, so it can hold
more than the purchase just made. `selectApplePurchase(purchases, challenge)` decides which entry, if
any, pays for this challenge:

1. Take the entries that are this app's products for the challenge's plan
   (`listApplePurchaseMatches`), newest first.
2. Skip any entry whose `transaction_id` is already recorded in `payments`, noting whether it was
   recorded for **this** challenge (`alreadyApplied`, and the newest such entry is kept as `applied`)
   or another one (`usedElsewhere`).
3. Of the unrecorded entries, take the first that is eligible: a plan product only when the
   challenge is `UNPAID`; an upgrade product only when the challenge is a paid Premium one.

`verifyApplePayment` then answers: a selected entry → record it and activate or upgrade; none, but
`alreadyApplied` → `finishAppliedPurchase`, then **200** with `type: 'already_applied'` (so a retry or
a restore still lets the app finish the transaction); none, but `usedElsewhere` → **409**; otherwise
**400**.

`finishAppliedPurchase(challenge, applied)` completes a purchase whose payment row was written but
whose effect was not — the request died between the two steps. Without it the retry would answer
"already applied", the app would finish the StoreKit transaction, and the organizer would have paid
for a challenge that is still `UNPAID`. For a plan product it writes the tier and activates, but only
while the challenge is `UNPAID` **and has never been activated** (`activated_at` is null): a challenge
an admin moved back to `UNPAID` is not re-activated by an old receipt. For an upgrade product it sets
the plan to Pro when the challenge is still a paid Premium one. In every other case it does nothing.
Looking past used entries is what keeps an old unfinished transaction from blocking a new purchase.

## Apple receipt verification (`appleIap.service.ts`)
- `verifyAppleReceipt(receiptData)` posts the base64 receipt to Apple's **production**
  `verifyReceipt`, and **falls back to sandbox** when Apple returns status `21007` (sandbox receipt
  sent to production). Throws on any non-zero status.
- `APPLE_IAP_SHARED_SECRET` is sent as `password` (required for auto-renewable subs; harmless here).

## Edge cases
- **Activation happens once, from `UNPAID` only.** `activateChallengeAfterPayment` calls
  `activateUnpaidChallenge`, a single `UPDATE challenges SET status, activated_at WHERE id = … AND
  status = 'unpaid'`. If no row matches, the challenge was already activated and the function returns
  without notifying, starting a bingo task or posting the weigh-in prompt. This is what makes every
  caller safe to repeat — Stripe redelivers `charge.succeeded`, `POST /api/payment/confirm` and
  `POST /api/payment/apple/verify` are client-callable — and it is safe at any distance in time: a
  replay weeks later cannot move a running or finished challenge back to `PENDING`. Because the
  condition is in the `WHERE`, two concurrent activations cannot both win.
- **Payment rows are deduplicated by `(stripe_payment_id, type)`** (constraint
  `payments_stripe_payment_id_type_unique`, migration `033`). `createPayment` catches Sequelize's
  `UniqueConstraintError`, looks the existing row up and returns it, so recording a payment is
  idempotent and callers still receive a `Payment`.

  **The key is the pair, not `stripe_payment_id` alone.** Three of the five `PAYMENT_EVENT_TYPES`
  (`charge.succeeded`, `charge.updated`, `charge.failed`) carry the **same Charge object**, and the
  controller stores `body.data.object.id` — so one successful payment legitimately writes a `pi_…`
  row plus multiple `ch_…` rows sharing an id. A constraint on the id alone would reject the
  `charge.updated` row and 500 the webhook into a Stripe retry loop. Verified 2026-08-05: grouped by
  id alone stage showed 32 collisions, but grouped by `(id, type)` **both** stage and prod returned
  zero — every collision was this legitimate shape, so no data needed cleaning before the migration.
- **`paymentWebhook` always responds.** Its catch previously logged and returned nothing, leaving
  Stripe on a dead request until timeout — which reads as a delivery failure and triggers a retry.
  It now sends `500` (guarded on `res.headersSent`), so a retry is a deliberate signal rather than a
  side effect of silence. This matters more with the constraint in place: `createPayment` runs
  *before* the activation block, so an unhandled throw there would skip activation as well.
- Sandbox vs production receipts are handled by the `21007` fallback.
- Apple Sign In and Apple IAP are iOS-only; the Android build keeps Google sign-in / Stripe.

## Restore purchases (App Store Guideline 3.1.1)
Added 2026-11-03 after build 1.2.0 (18) was rejected: "limited-duration consumable products, but
does not include a restore mechanism." Apple's prescribed shape for consumables is an **account** the
purchase is bound to, so it follows the user to any device — which this app already has: a paid
challenge is server-side state activated by `verifyApplePayment`, and signing in on another device
shows it. What was missing was (a) any restore affordance, and (b) handling for a StoreKit transaction
that Apple completed but the app never finished — `purchaseUpdatedListener` is only registered for the
lifetime of `purchaseProduct`, so a verify call that failed (network drop, app killed) left the
transaction in `SKPaymentQueue` forever, the organizer charged, and the challenge `UNPAID`.

- `services/iap.service.ts` `getPendingPurchases()` — `getPendingPurchasesIOS()`, the unfinished
  transactions still in the queue (`RNIapIos.swift` `getPendingTransactions`), each with its
  `productId` and `transactionReceipt`.
- `hooks/useRestorePurchases.ts` — `restore()` (iOS only; resolves `{0,0}` elsewhere): opens the
  connection, lists pending purchases, and matches each to **exactly one** organized challenge via
  `findChallengeFor`: a Premium/Pro create product → the user's single `UNPAID` challenge on that plan
  (`APPLE_IAP_PLAN_BY_PRODUCT_ID` in `config/index.ts`, covering the standard **and** discounted
  products); either upgrade product (`APPLE_IAP_UPGRADE_PRODUCT_IDS`) → the user's single paid
  `premium` challenge. A match is re-sent to `POST /api/payment/apple/verify` (idempotent per
  `transaction_id` + challenge — see *Anti-fraud controls*; the backend decides create-vs-upgrade from
  the receipt) and, on success, `completePurchase` finishes the transaction. Zero or several candidates
  → the transaction is left pending and counted as `unresolved` rather than guessed. Once a transaction
  has been verified for a challenge, that challenge is excluded for the rest of the run, so two
  pending transactions for the same product cannot both be applied to it. A transaction that fails
  to verify does not exclude the challenge, so the next pending transaction can still pay for it. Ends with a silent
  `fetchChallenges(true)`. Returns `{ restored, unresolved }`.
- `screens/dashboard/Profile.tsx` — iOS-only **"Restore Purchases"** button above "Delete Account"
  (every mode but `edit`), with the hint *"Purchases are linked to your account and available on any
  device you sign in to."* — the registration wording Apple asked for. The result alert says what
  happened: restored N / nothing to restore (account-linked explanation) / unmatched → contact
  support.

`getAvailablePurchases` is deliberately not used: under StoreKit 1 it is `restoreCompletedTransactions`,
which never returns consumables, so it would always be empty here. Android has no IAP module and the
button is not rendered there.

## `iap.service.ts` must fetch products before purchasing them
`purchaseProduct(sku)` calls `getProducts({ skus: [sku] })` before `requestPurchase({ sku })`. This
is required, not defensive: `react-native-iap`'s iOS layer keeps its own cache of products seen
via `getProducts`/`getSubscriptions`, and `requestPurchase` only resolves a SKU already in that
cache — otherwise it rejects with `E_DEVELOPER_ERROR` / `"Invalid product ID."`. The app never calls
`react-native-iap`'s `setup()`, so it runs in the library's default **StoreKit 1 mode**
(`node_modules/react-native-iap/ios/RNIapIos.swift:220-232`, `validProducts`); the StoreKit 2 module
(`RNIapIosSk2.swift`) has the same precondition but is not the one in use. This bit every iOS purchase path
(Premium, Pro, and the upgrade product) until fixed 2026-09-01, since none of them ever called
`getProducts` first. Both `PayChallenge.tsx`'s `handleApplePurchase` and
`UpgradeToProModal.tsx`'s `handleUpgrade` call the shared `purchaseProduct`, so this one fix covers
every product.

## Apple Pay / PassKit is deliberately not enabled on iOS
`StripeProvider` in `apps/mobile/App.tsx` is initialized **without** `merchantIdentifier` — comment
there explains why: iOS purchases go through Apple IAP (see above), not Apple Pay, and adding PassKit
support without a real use of it previously triggered an App Store Guideline 2.1 review finding.
Consequently, **no `initPaymentSheet` call on iOS may request `applePay`** — doing so forces the
native Stripe SDK to require a `merchantIdentifier` that doesn't exist, which throws `Failed to
initialize payment: 'merchantIdentifier' is required` the moment the sheet tries to init. Fixed
2026-09-01 in `components/play-challenge/PaymentModal.tsx` (the pay-for-existing-challenge modal),
which had an orphaned `applePay: { merchantCountryCode: 'AU' }` block that
`screens/create-challenge/PayChallenge.tsx`'s equivalent call never had — the two `initPaymentSheet`
call sites must stay in sync on this (`googlePay` is fine on both; `applePay` on neither).

**Known loose end:** `apps/mobile/ios/HealthBingo/Info.plist` still declares
`NSApplePayMerchantIdentifiers` (`merchant.com.healthbingo.app`) with no matching
`com.apple.developer.in-app-payments` entitlement and no `merchantIdentifier` wired anywhere — an
orphaned artifact from before Apple Pay was dropped. It's inert today, but worth removing next time
this area is touched, since a declared-but-unentitled Apple Pay merchant ID is the kind of mismatch
App Store review has flagged before on this app (see the Guideline 2.1 comment above).

## `react-native-iap` is not linked on Android (Play Billing compliance)
`react-native-iap`'s Android project pins `com.android.billingclient:billing-ktx` to its own
`RNIap_playBillingSdkVersion` default — **7.0.0** in 12.16.4. Google Play scans the uploaded AAB for
that library and, from **2026-08-31**, rejects any upload below **8.0.0**; the app was flagged in Play
Console for exactly this even though **Android never makes a Play Billing purchase**. Overriding the
version to 8.x is not an option: `RNIapModule.kt` calls `queryPurchaseHistoryAsync`,
`PurchaseHistoryRecord`, and the no-arg `enablePendingPurchases()`, all removed in Billing 8.0, so the
Kotlin no longer compiles.

The fix is therefore to keep the library off Android entirely — `react-native.config.js` sets
`dependencies['react-native-iap'].platforms.android = null`. Autolinking then drops both `RNIapPackage`
and the library's Gradle project, and `:app:releaseRuntimeClasspath` resolves with **zero**
`com.android.billingclient` entries, so nothing is left for Play to flag on any future Billing deadline.
Removing the library's Gradle project also removes its `store` flavor dimension, which is why
`android/app/build.gradle` no longer needs `missingDimensionStrategy 'store', 'play'` — it is the only
dependency in the tree that declared flavors.

**The constraint this creates:** `src/services/iap.service.ts` has no native module on Android, so its
four exports must stay behind a `Platform.OS === 'ios'` guard at every call site
(`PayChallenge.tsx`, `PaymentModal.tsx`, `UpgradeToProModal.tsx`). The JS side is import-safe — `react-native-iap`
only destructures `NativeModules` at module scope and touches the native module inside functions — so
an unguarded call fails at invocation, not at import. **If Android ever needs Play Billing** (Play
policy requires it for digital goods sold in-app, which today go through Stripe), re-linking means
upgrading `react-native-iap` past 12.x for a Billing 8+ native layer, not flipping this flag back.

## Plan catalogue & product IDs (shared domain constants)
The plan catalogue (`PaymentPlans`) and the **canonical** Apple IAP product-ID defaults
(`APPLE_PRODUCT_IDS` keyed by `CategoryPlan`, `APPLE_UPGRADE_PRODUCT_ID`) live in
`@healthbingo/domain` (`plan.ts`) — one source of truth for backend and mobile.
- **Backend** (`constants/plan.ts`) re-exports `PaymentPlans` unchanged and rebuilds the product IDs
  by layering `APPLE_IAP_PREMIUM_ID` / `APPLE_IAP_PRO_ID` / `APPLE_IAP_UPGRADE_ID` env overrides on
  the package defaults (so deployments can point at different App Store Connect products).
- **Mobile** does not hardcode which product to buy: purchase screens take the product ID from
  `GET /api/payment/pricing`. `config/index.ts` keeps the canonical strings only for
  restore-purchase matching.

## Displayed price on iOS uses Apple's StoreKit price, not the USD catalogue
The server's prices (`PLAN_PRICES`) are what Stripe charges on Android, but they are
**not** what Apple actually charges, since each product's real price is set by a price tier in App
Store Connect and converted to the buyer's storefront currency by Apple. Showing the raw catalogue
figure on iOS let the in-app price (e.g. "$24.99") visibly disagree with the price StoreKit's own
purchase sheet shows at checkout (e.g. "$39.99 AUD") — flagged by the client 2026-09-23 as a likely
cause of purchase abandonment.

Fixed by fetching each product's `localizedPrice` from `react-native-iap`'s `getProducts` (wrapped as
`iap.service.ts`'s `getProductList`) via the `useApplePrices(skus)` hook (`hooks/useApplePrices.ts`),
which returns `{ prices: { [sku]: localizedPrice }, failed }` — iOS only; on Android `prices` stays
empty and `failed` false, since the server's price is correct there (Stripe is the actual
charge). Four call sites: `ChoosePlan.tsx`'s `PriceCard`s (Premium **and** Pro, the first prices a
user sees, one `useApplePrices` call over the SKUs the server returned for this user), and
`PayChallenge.tsx`, `PaymentModal.tsx` and `UpgradeToProModal.tsx` through `usePlanPrice` /
`useUpgradePrice` (`hooks/usePricing.ts`). This does not change what
Apple actually charges — only what the app displays beforehand; the App Store Connect price tier for
each product ID remains the source of truth for the charged amount.

**iOS shows no USD figure while StoreKit is still being asked** (since 2026-10-23). The first version
of the fix fell back to `"$34.99 USD"` the instant the screen rendered, so the client's build-17 test
showed "$34.99" next to a "$59.99" purchase sheet — Pro's USD price and its AUD price look like the
same currency, so an early fallback is indistinguishable from a wrong price. Every call site now
routes through `applePriceLabel(price, failed)` (same file): `undefined` on Android (the caller's USD
string wins), otherwise StoreKit's string, `"…"` while the retries below are still running, and the
caller's USD string again only once the hook has **definitively failed** (e.g. simulator with no
StoreKit configuration — see below). **StoreKit's string carries its ISO currency code** (since
2026-10-25): `fetchLocalizedPrices` builds `"<localizedPrice> <currency>"` from the product payload
(`RNIapIos.swift` returns both), so an Australian storefront shows `"$39.99 AUD"` and a US one
`"$24.99 USD"`. Apple's own formatting uses bare symbols, and `$` is shared by a dozen currencies —
without the code, a US-storefront answer is pixel-identical to the app's USD fallback, which is
exactly what sent the client's build-17/18 reports down the wrong path (below). A "Price at checkout" label for the failed state was tried and
dropped the same day: a real price, even in the wrong currency, beats a placeholder on the plan
cards. `UpgradeToProModal`'s "Pay only the … difference" sentence drops the amount on iOS while
pending rather than embedding "…" in prose. Its price tag is the one layout that styles amount and
currency apart (26 px amount over an 11 px code), so it runs the label through `splitPriceLabel`
(`"$9.99 USD"` → `["$9.99", "USD"]`, split on the last space) and caps the tag at half the card with
`adjustsFontSizeToFit`; rendering the whole label in the amount style clipped it off the card in
build 19.

**The hook retries.** `getProducts` (`react-native-iap` 12.16.4, StoreKit 1 mode) can return an
empty product list or throw on a cold first call right after `initConnection`, and the first version
swallowed that silently with no second attempt — so a single flaky fetch left the USD fallback on
screen for the whole visit. `useApplePrices` now makes up to three attempts (`RETRY_DELAYS_MS` =
1.5 s, then 4 s) for whichever skus are still missing, publishes partial results as they arrive, and
sets `failed` only after the last attempt. Build 17's "$34.99" and build 18's "$24.99" were **not**
this fallback: both screenshots lacked the `" USD"` suffix the fallback string always carries, so
StoreKit answered — with a US-storefront price (the storefront effect below). The retry still earns
its place for the cold-fetch case.

**StoreKit product fetches must never overlap** (fixed 2026-11-26). In StoreKit 1 mode
`react-native-iap`'s native `getItems` keeps only the newest request (`ios/LatestPromiseKeeper.swift`):
starting a second one cancels the first and rejects its promise with `E_CANCELED`. The hook used to
fetch each sku with its own `getProduct` call inside a `Promise.all`, so any screen asking for two
skus cancelled its own first request, the `Promise.all` rejected, and every retry failed the same
way — deterministic, not flaky. `ChoosePlan` is the only two-sku caller, which is why the plan cards
showed `"…"` and then the USD fallback on every visit while the single-sku screens (`PayChallenge`,
both modals) showed the local price: the client's 2026-11 report of "local currency at checkout, USD
on the plan screen". Two guards now:
- `fetchLocalizedPrices` makes **one** `getProductList(skus)` call for all wanted skus and maps the
  returned products by `productId`.
- `iap.service.ts` `getProductList` chains every fetch onto a module-level `productFetchQueue`
  promise, so calls from different hooks/screens — and the `getProduct` that `purchaseProduct` runs
  before `requestPurchase` — run one after another instead of cancelling each other. A failed fetch
  does not poison the queue (`productFetchQueue = run.catch(() => undefined)`); the caller still
  receives the rejection. `getProduct(sku)` is now `getProductList([sku])[0]`.

Do not call `react-native-iap`'s `getProducts` directly anywhere else — go through `getProductList`.

**Android shows the server's price in the user's currency.** Stripe charges exactly that amount and
currency, so the label always matches the payment sheet. How the currency is chosen:
`docs/features/pricing-tiers.md` § *Currency*.

**On the iOS Simulator, StoreKit never returns products** unless a StoreKit Configuration file is
attached to the run scheme — there is none in `ios/` today, so a simulator run shows `"…"` for ~5.5 s
and then the USD catalogue price, by design. To see real prices locally: Xcode → File → New → File →
*StoreKit Configuration File*, tick *Sync this file with an app in App Store Connect* (it pulls the
three products and their price tiers), then Product → Scheme → Edit Scheme → Run → Options → *StoreKit
Configuration*. A failed simulator fetch is **not** evidence of a device-side problem.

**Sandbox storefront caveat (testing only).** StoreKit 1's `localizedPrice` is formatted with
`SKProduct.priceLocale` — the storefront of whichever account StoreKit is using at fetch time — while
the purchase sheet uses the **sandbox tester's** storefront. If the device's App Store account and the
sandbox tester are in different countries, the pre-purchase price and the sheet legitimately disagree
in sandbox; for real users both come from the same Apple ID, so this cannot happen in production.
This is what the client hit on builds 17–19: in-app `"$24.99 USD"` / `"$9.99 USD"` against
`A$39.99` / `A$14.99` purchase sheets. Build 19's recording (2026-11-09) settled that StoreKit, not
the fallback, produced those figures — the upgrade modal showed `$9.99`, a number only StoreKit knows
(the app's own fallback is `$10`).

**It is a TestFlight quirk, not the device's Apple ID region** (corrected 2026-11-09 — the earlier
advice to "sign the sandbox tester in first" did not help and should not be repeated). TestFlight
builds always run in the sandbox, and many developers report the product-metadata request returning
the **USA/USD** storefront there regardless of the account's real storefront, on StoreKit 1 and 2
alike, while the purchase sheet shows the correct local currency and the same account gets local
prices from an Xcode-installed build (Apple Developer Forums threads 849485, 850552, 843085, 855629;
no statement from Apple). Consequences: (1) a TestFlight recording on a non-US account **will** show a
USD in-app price next to a local-currency sheet — say so in the App Review notes rather than trying
to fix it in code; (2) correctness for real customers can only be confirmed on the App Store build
after release, or with an Xcode-installed build on a device — `[UNKNOWN — needs verification]` until
one of those is done.

## Implementation files
- Shared: `@healthbingo/domain` `plan.ts` (`PaymentPlans`, `PaymentPlan`, `APPLE_PRODUCT_IDS`, `APPLE_UPGRADE_PRODUCT_ID`).
- Backend: `controllers/payment.controller.ts` (`verifyApplePayment`), `routes/payment.route.ts`,
  `schemas/payment.schema.ts` (`verifyApplePaymentSchema`), `services/appleIap.service.ts`,
  `services/challengeActivation.service.ts`, `services/stripe.service.ts`, `constants/plan.ts` (env-override shim).
- Mobile: `services/iap.service.ts` (`getProduct`, `getProductList`), `hooks/useApplePrices.ts`, `services/payment.service.ts`,
  `config/index.ts`, `screens/create-challenge/ChoosePlan.tsx` + `components/create-challenge/PriceCard.tsx`,
  `screens/create-challenge/PayChallenge.tsx`, `components/play-challenge/PaymentModal.tsx`,
  `components/play-challenge/UpgradeToProModal.tsx`.

## Config
Requires `APPLE_IAP_SHARED_SECRET`, `APPLE_IAP_PREMIUM_ID`, `APPLE_IAP_PRO_ID`,
`APPLE_IAP_UPGRADE_ID`, and optionally the three `APPLE_IAP_*_DISCOUNTED_ID` overrides (plus Stripe
keys). See `apps/backend/.env.example`. When these env vars are
unset, the backend falls back to the canonical defaults in `@healthbingo/domain` `plan.ts`.

Per-endpoint request/response **bodies** live in the Joi schemas (`schemas/payment.schema.ts`) and
controllers; the endpoint list + auth is in `docs/api.md`. The plan→product-ID mapping is
`CategoryPlan` → `APPLE_PRODUCT_IDS` in `@healthbingo/domain` `plan.ts`.
