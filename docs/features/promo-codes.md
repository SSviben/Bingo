# Feature: Promo codes

Admins mint promo codes in the dashboard; organizers redeem one on a paid challenge to activate it
for free. A redemption activates the challenge exactly as a real payment would (`ACTIVE` if it starts today,
else `PENDING`) and decrements the code's remaining uses — it never touches Stripe or Apple IAP.

## iOS restriction (App Store Guideline 3.1.1)

**Redemption is Android-only in the mobile app**, fixed 2026-09-16 after submission `1.2.0 (15)` was
rejected: unlocking Premium/Pro via a promo code with no App Store transaction behind it is exactly
what 3.1.1 prohibits. `PromoCodeField` is gated behind `Platform.OS !== 'ios'` in both consumers
(`PayChallenge.tsx`, `PaymentModal.tsx`), and `handlePayNow` in both won't take the promo branch on
iOS regardless of `isValidatePromoCode`. iOS organizers only ever see the Apple IAP purchase button.

The backend endpoints, `promos` table, and admin dashboard are **unchanged and still fully active** —
Android continues to redeem codes exactly as before. This is a mobile-client-only restriction, not a
platform capability gap: Android was never inside this guideline to begin with, since Android
purchases go through Stripe, not Play Billing (`docs/features/challenge-payments.md`).

**Not yet implemented:** an App-Store-compliant path for iOS (e.g. Apple's own IAP Offer/Promo Codes,
generated in App Store Connect rather than this dashboard) is deferred pending the client's marketing
requirements — Apple's codes cannot be edited/expired/toggled from `PromoCodeManagement.tsx` the way
the current ones can, so it's a real workflow change, not just a code change.

## Code format

Promo codes are **fixed length: 12 characters** (`PROMO_CODE_LENGTH` in `@healthbingo/domain`
`promo.ts` — the single source of truth shared by backend generation and the mobile input).

Characters are drawn from a 32-symbol unambiguous alphabet, `CODE_ALPHABET` in
`apps/backend/src/utils/random.ts`: digits `2-9` and letters `A-Z` minus `I` and `O`. Dropping
`0/O` and `1/I` removes the transcription errors that dominate manually typed codes. Twelve symbols
from a 32-symbol alphabet is **60 bits** of entropy, so guessing is infeasible and collisions
against the `promos.code` unique index are negligible.

> **History.** Before 2026-08-04 `generateCode` derived codes from
> `Math.random().toString(36).substring(2, 2 + length)`. Because that base-36 expansion is only
> ~11–13 characters long (and drops trailing zeros), a request for 16 characters produced **8–13**
> characters instead — 10 or 11 in 97% of cases. Codes minted before that date are therefore
> variable-length and use the full base-36 alphabet. They remain valid: lookup is exact-match on
> the stored string and no length constraint is enforced anywhere. Only the mobile *auto-validate*
> trigger is length-gated, so a legacy code is redeemed by tapping the validate button.

`generateCode` is shared, so the fix also made **invitation codes** (8 chars,
`challenge.controller.ts`) and **email verification codes** (6 chars, `verificationCode.service.ts`)
truly fixed length. It now uses `crypto.randomInt` rather than `Math.random()`, which was
predictable from prior outputs.

## Backend

### `utils/random.ts`
- `CODE_ALPHABET` — module-level 32-character string, described above.
- `generateCode(length = 8)` — loops `length` times, appending `CODE_ALPHABET[randomInt(32)]`.
  `randomInt` is imported from node's `crypto` and gives an unbiased index (rejection sampling
  internally), so every position is uniform. Returns exactly `length` characters, always.
- `shuffleArray(array)` — unrelated Fisher–Yates used for board card ordering; still on
  `Math.random()`, which is fine for non-security shuffling.

### `controllers/promo.controller.ts`
- `generatePromoCode` — reads `expiration_duration` (days) and `usage_limit` from the body, converts
  the duration to an absolute `expiration_date`, calls `generateCode(PROMO_CODE_LENGTH)`, and
  persists via `createPromo`. `PROMO_CODE_LENGTH` is imported from `../interfaces`, which re-exports
  `@healthbingo/domain`.
- `validatePromoCodeController` — thin wrapper over `utils/promo.validatePromoCode`; returns the
  promo row on success, forwards the built `AppError` on failure.
- `payWithPromoCode` — loads the challenge, **rejects a caller who is not its organizer (403)**,
  validates the code, rejects anything not in `UNPAID`, records `promo_code`, then hands off to
  **`activateChallengeAfterPayment`** — the same activation the Stripe webhook and Apple verify use.
  Until 2026-08-05 it instead wrote `status: PENDING` itself and returned, so a promo-redeemed
  challenge **starting that day** never went `ACTIVE`, its first bingo task never started, and the
  weigh-in prompt never posted; it sat idle until the nightly `advanceToNextWeek`. The promo's
  `usage_limit` is decremented **after** activation succeeds — decrementing first meant a failure
  burnt a use and left the organizer with nothing. The ownership check lives in the controller
  rather than `requireParticipantRole` because `challenge_id` arrives in the **body**, not as a
  `:challenge_id` route param, so the middleware cannot see it. It runs **before** the promo lookup —
  an unauthorised caller should not cause work, and until 2026-08-05 there was no check at all, so any
  authenticated user could burn a code's remaining uses against any stranger's unpaid challenge.
- `getPromos` / `togglePromoStatus` / `updatePromo` / `deletePromo` — admin lifecycle.

### `utils/promo.ts`
`validatePromoCode(code)` fetches by code (soft-deleted rows excluded) and returns
`{ isValid, promo?, error? }`, rejecting with 404 when missing, 400 when `expiration_date` is past,
and 400 when `usage_limit <= 0`.

## Mobile

### `hooks/usePromoCode.ts`
Owns all promo-input state so `PayChallenge` and `PaymentModal` share one implementation.

- **State** — `promoCode` (the raw input, uppercased), `isValid` (last verdict from the server),
  `isValidating` (request in flight).
- **`requestId` ref** — a monotonically increasing counter that identifies the current request. Every
  code path that resolves a request compares its captured id against `requestId.current` and bails
  out if they differ, so a response that arrives after the user has edited the field can never write
  stale state.
- **`onInvalidRef`** — holds the caller's `onInvalid` callback in a ref so `runValidation` can stay a
  stable `useCallback` with an empty dependency list.
- **`runValidation(code)`** — bumps `requestId`, flips `isValidating` on, awaits
  `services/promo.service.validatePromoCode`, then (if still current) sets `isValid` and fires
  `onInvalid` with the server's message on rejection. The `finally` clears `isValidating` only for
  the still-current request.
- **`setPromoCode(text)`** (exported name for the internal `changePromoCode`) — uppercases the text,
  clears `isValid`, clears `isValidating`, and bumps `requestId` to discard any in-flight response.
  **This is what removes the green check the moment the user edits a previously accepted code**, so
  the discounted price and the "Apply Promo & Pay" button cannot disagree with the field contents.
- **`validateNow()`** — manual trigger for the button; no-ops on an empty field or while a request is
  already running. Needed for legacy variable-length codes that never hit the auto-trigger.
- **`reset()`** — clears everything; used on modal close and after a successful redemption.
- **Auto-validation effect** — watches `promoCode`; when the trimmed value is exactly
  `PROMO_CODE_LENGTH` characters it schedules `runValidation` after `AUTO_VALIDATE_DELAY_MS`
  (400 ms) and clears that timer on cleanup. The debounce keeps a code from being submitted while
  the user is still typing past the 12th character, and collapses paste-then-edit into one request.

### `components/common/PromoCodeField.tsx`
Presentational field extracted from the two screens that previously duplicated it verbatim. Takes
`value`, `onChangeText`, `onValidate`, `isValid`, `isValidating`. The `TextInput` sets
`autoCapitalize="characters"`, `autoCorrect={false}`, and `maxLength={PROMO_CODE_LENGTH}` — the
backend lookup is case-sensitive and every generated code is uppercase, so normalising input at the
edge is what makes auto-validation fire reliably. The button renders three states:

| State | Button |
|---|---|
| Idle / not yet valid | `outline` variant, green `check` icon |
| Validating | `loading` — `CustomButton` swaps the icon for an `ActivityIndicator` |
| Valid | `primary` variant, white `check-circle` icon |

### Consumers
Both consumers render `PromoCodeField` only when `Platform.OS !== 'ios'` — see *iOS restriction* above.

- `screens/create-challenge/PayChallenge.tsx` — shown while `challenge.status === 'unpaid'`. A valid
  code switches the price display to struck-through original + `$0.00` and retargets "Pay Now" to
  `payWithPromoCode`; otherwise the screen falls through to Apple IAP (iOS) or the Stripe payment
  sheet (Android).
- `components/play-challenge/PaymentModal.tsx` — same field and same branch for paying an existing
  unpaid challenge from gameplay; calls `reset()` on close and after success.

## Admin

`pages/PromoCodeManagement.tsx` + `hooks/usePromoCodes.ts` + `services/promoCodeService.ts` create,
list, edit (expiration/usage), and toggle promo codes. The code string itself is server-generated and
read-only in the UI, so nothing there depends on its length.

## Edge cases

- **Legacy codes are shorter than 12.** They validate manually but not automatically. There is no
  migration — regenerating them would invalidate codes already distributed.
- **Editing after a successful validation** clears the verdict (see `setPromoCode` above). Before
  2026-08-04 the check stayed lit and the UI showed a `$0.00` price for a code the user had since
  changed; the payment then failed server-side.
- **Typing past 12 characters** — `maxLength` blocks it in the field, and the 400 ms debounce guards
  against a request firing mid-keystroke.
- **Concurrent redemptions** — `decrementPromoUsage` clamps at 0 via
  `Math.max(0, usage_limit - 1)`, but read-then-write is not atomic, so two simultaneous redemptions
  of a one-use code can both succeed. `[UNKNOWN — needs verification]` whether this has occurred in
  production; a conditional `UPDATE ... WHERE usage_limit > 0` would close it.
- **Code collisions** — the unique index on `promos.code` would surface as an unhandled 500 from
  `createPromo`. At 60 bits this is negligible, and there is no retry loop.

## Implementation files

- Shared: `packages/domain/src/promo.ts` (`PROMO_CODE_LENGTH`, `PromoAttributes` + Creation/Update).
- Backend: `utils/random.ts`, `utils/promo.ts`, `controllers/promo.controller.ts`,
  `routes/promo.route.ts`, `schemas/promo.schema.ts`,
  `services/database.service/promo.service.ts`, `database/models/Promo.ts`,
  `database/migrations/021-create-promos.js`.
- Mobile: `hooks/usePromoCode.ts`, `components/common/PromoCodeField.tsx`,
  `services/promo.service.ts`, `screens/create-challenge/PayChallenge.tsx`,
  `components/play-challenge/PaymentModal.tsx`.
- Admin: `pages/PromoCodeManagement.tsx`, `hooks/usePromoCodes.ts`, `services/promoCodeService.ts`.

Endpoint list and auth live in `docs/api.md`; the `promos` table is in `docs/data-model.md`.
