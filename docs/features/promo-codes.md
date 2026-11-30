# Feature: Promo codes (REMOVED)

> **Deprecated 2026-11-30.** Promo codes were removed from backend, admin, mobile and the shared
> package and replaced by admin-granted pricing tiers — see **`docs/features/pricing-tiers.md`**.
> This file is kept only as the pointer and for the facts below.

## Why they were removed

Admins minted codes in the dashboard and organizers redeemed one to activate a paid challenge for
free, with no Stripe or Apple transaction. App Store submission `1.2.0 (15)` was rejected for exactly
that under Guideline 3.1.1, so from 2026-09-16 redemption was Android-only and iOS had no discount
path. A rejected interim idea was gating a $0 App Store product behind the custom code — judged a
high risk of a repeat rejection. Apple's own offer codes remain an open question in
`pricing-tiers.md`.

## What is left behind

- **Database:** the `promos` table (migration `021`) and the `challenges.promo_code` column were
  **not** dropped. They are the only record of issued codes and of which challenges a code activated;
  the admin Challenges table still shows the column. Nothing writes either any more.
- **Legacy codes:** codes minted before 2026-08-04 are 8–13 characters; later ones are exactly 12,
  from the 32-symbol unambiguous alphabet.
- **`utils/random.ts` `generateCode`** was shared with the promo feature and is still live for
  invitation codes (8 chars) and email verification codes (6 chars): exactly `length` characters drawn
  with `crypto.randomInt` from `CODE_ALPHABET` (digits `2-9`, letters `A-Z` minus `I` and `O`).
