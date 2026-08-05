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
   - for weight-loss **Pro** challenges, posts the weigh-in prompt message + notification —
     **on first activation only** (see *Idempotency* below).

## Apple receipt verification (`appleIap.service.ts`)
- `verifyAppleReceipt(receiptData)` posts the base64 receipt to Apple's **production**
  `verifyReceipt`, and **falls back to sandbox** when Apple returns status `21007` (sandbox receipt
  sent to production). Throws on any non-zero status.
- `APPLE_IAP_SHARED_SECRET` is sent as `password` (required for auto-renewable subs; harmless here).

## Edge cases
- **Idempotency: `activateChallengeAfterPayment` is safe to call more than once** (guard added
  2026-08-05). It reads the challenge's status into `wasAlreadyActive` **before** writing the new
  status, then gates the weigh-in message on `!wasAlreadyActive`. The guard is on the *transition*,
  not the resulting state — checking `updatedChallenge.status === ACTIVE` after the write is always
  true and was the original bug. The other two effects need no guard: the `ACTIVE`/`PENDING` write is
  naturally idempotent, and the first-bingo-task start is already gated on `status === Ready`.

  This matters on **both** entry points, not just webhooks: Stripe retries `charge.succeeded` on any
  non-2xx and may deliver an event more than once, and `POST /api/payment/apple/verify` is
  **client-callable**, so an app-side retry, a double tap, or a relaunch that re-verifies a stored
  receipt calls it again.

  Two limits, both deliberate:
  - **Payment rows are still duplicated.** `createPayment` has no equivalent guard, so a repeat
    delivery writes another row. Reporting/revenue accuracy only, no user-visible effect; a
    uniqueness constraint on `stripe_payment_id` is the real fix. Tracked in `known-issues.md` #17.
  - **Not race-safe.** The guard reads state before the write, so two *concurrent* activations could
    both observe non-`ACTIVE`. Sequential retries — the realistic case — are covered; full safety
    needs a conditional `UPDATE … WHERE status != 'ACTIVE'` branching on the affected-row count.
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
