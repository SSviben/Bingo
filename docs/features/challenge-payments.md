# Feature: Challenge payments (Stripe + Apple IAP)

Paid challenges (Premium / Pro, and Premium→Pro upgrades) are purchased either via **Stripe**
(card) or **Apple In-App Purchase** on iOS. Both paths converge on one server-side activation step.

A third path bypasses both: redeeming a **promo code** activates a challenge for free — see
`docs/features/promo-codes.md`.

## Behavior

1. The mobile app fetches plans (`GET /api/payment/plans`) and lets the organizer pay.
2. **Stripe path:** client gets a PaymentIntent secret (`GET /api/payment/client-secret`), confirms
   (`POST /api/payment/confirm`); Stripe later calls `POST /api/payment/webhook`
   (`charge.succeeded`).
3. **Apple IAP path (iOS):** the app buys via `react-native-iap` (`apps/mobile/src/services/iap.service.ts`)
   and sends the receipt to `POST /api/payment/apple/verify`.
4. **Activation (shared):** both the Stripe webhook and the Apple verify endpoint call
   `activateChallengeAfterPayment` (`challengeActivation.service.ts`), which:
   - sets the challenge to `ACTIVE` (if it starts today) or `PENDING`,
   - starts the first bingo task (`BingoTaskStatus`),
   - for weight-loss **Pro** challenges, posts the weigh-in prompt message + notification.

## Apple receipt verification (`appleIap.service.ts`)
- `verifyAppleReceipt(receiptData)` posts the base64 receipt to Apple's **production**
  `verifyReceipt`, and **falls back to sandbox** when Apple returns status `21007` (sandbox receipt
  sent to production). Throws on any non-zero status.
- `APPLE_IAP_SHARED_SECRET` is sent as `password` (required for auto-renewable subs; harmless here).

## Edge cases
- **Idempotency (verified 2026-07-01): there is no explicit guard.** `activateChallengeAfterPayment`
  unconditionally sets the status to `ACTIVE`/`PENDING` (naturally idempotent) and, when it lands on
  `ACTIVE`, starts the first bingo task and — for a weight-loss **Pro** challenge — posts the weigh-in
  message. So a **duplicate `ACTIVE` activation (e.g. a Stripe webhook retry) would re-post the weigh-in
  message + notification.** Consider gating the message on a first-activation check. (The weight-loss
  category id is a named constant `WEIGHT_LOSS_CATEGORY_ID` here, but the same UUID is inlined in
  `createChallenge`/`leaderboard` — worth centralizing.)
- Sandbox vs production receipts are handled by the `21007` fallback.
- Apple Sign In and Apple IAP are iOS-only; the Android build keeps Google sign-in / Stripe.

## Plan catalogue & product IDs (shared domain constants)
The plan catalogue (`PaymentPlans`) and the **canonical** Apple IAP product-ID defaults
(`APPLE_PRODUCT_IDS` keyed by `CategoryPlan`, `APPLE_UPGRADE_PRODUCT_ID`) live in
`@healthbingo/domain` (`plan.ts`) — one source of truth for backend and mobile.
- **Backend** (`constants/plan.ts`) re-exports `PaymentPlans` unchanged and rebuilds the product IDs
  by layering `APPLE_IAP_PREMIUM_ID` / `APPLE_IAP_PRO_ID` / `APPLE_IAP_UPGRADE_ID` env overrides on
  the package defaults (so deployments can point at different App Store Connect products).
- **Mobile** (`config/config.ts`) imports the same canonical strings (no env layer) and re-exposes
  them as `APPLE_IAP_PRODUCT_IDS` / `APPLE_IAP_UPGRADE_PRODUCT_ID` for its IAP service.

## Implementation files
- Shared: `@healthbingo/domain` `plan.ts` (`PaymentPlans`, `PaymentPlan`, `APPLE_PRODUCT_IDS`, `APPLE_UPGRADE_PRODUCT_ID`).
- Backend: `controllers/payment.controller.ts` (`verifyApplePayment`), `routes/payment.route.ts`,
  `schemas/payment.schema.ts` (`verifyApplePaymentSchema`), `services/appleIap.service.ts`,
  `services/challengeActivation.service.ts`, `services/stripe.service.ts`, `constants/plan.ts` (env-override shim).
- Mobile: `services/iap.service.ts`, `services/payment.service.ts`, `config/config.ts`,
  `screens/create-challenge/PayChallenge.tsx`, `components/play-challenge/UpgradeToProModal.tsx`.

## Config
Requires `APPLE_IAP_SHARED_SECRET`, `APPLE_IAP_PREMIUM_ID`, `APPLE_IAP_PRO_ID`,
`APPLE_IAP_UPGRADE_ID` (plus Stripe keys). See `apps/backend/.env.example`. When these env vars are
unset, the backend falls back to the canonical defaults in `@healthbingo/domain` `plan.ts`.

Per-endpoint request/response **bodies** live in the Joi schemas (`schemas/payment.schema.ts`) and
controllers; the endpoint list + auth is in `docs/api.md`. The plan→product-ID mapping is
`CategoryPlan` → `APPLE_PRODUCT_IDS` in `@healthbingo/domain` `plan.ts`.
