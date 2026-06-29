# 0002 — Rename `@healthbingo/types` → `@healthbingo/domain` and consolidate shared domain constants

- **Status:** Accepted
- **Date:** 2026-06-28
- **Supersedes naming in:** ADR 0001 (which named the package `@healthbingo/types`)

## Context
The shared package `@healthbingo/types` never held only types: it exports runtime **enums**
(`ChallengeStatus`, `Role`, `CategoryPlan`, …) and `const` maps (the award constants), so it is a
built package, not a type-only one. The name "types" implied compile-time-erasable declarations and
misrepresented what the package is — a **domain model**.

Separately, the award constants were the *only* shared domain constant that had been consolidated
into the package. Other genuinely-shared domain data was duplicated across apps:
- The Apple IAP product-ID strings (`com.healthbingo.app.challenge.{premium,pro,upgrade_pro}`) were
  hardcoded in **both** `apps/backend/src/constants/plan.ts` and `apps/mobile/src/constants/config.ts`.
- The mobile `AWARDS` array re-declared award names/points/descriptions that already existed in the
  package, instead of deriving them.

App-local constants (API URLs, Stripe keys, client IDs, UI tokens, navigation screen names, the
backend-only Stripe webhook event set) are **not** domain data and were correctly left in place.

## Decision
- **Rename** the package and its folder to `@healthbingo/domain` (folder `packages/domain`, package
  name `@healthbingo/domain`). The name reflects that it is the domain model: types, enums, and the
  domain *constants* that define domain entities.
- **Consolidate shared domain constants** into the package:
  - New `plan.ts` module exports `PaymentPlans` (+ the `PaymentPlan` interface) and the canonical
    Apple IAP product-ID defaults (`APPLE_PRODUCT_IDS` keyed by `CategoryPlan`,
    `APPLE_UPGRADE_PRODUCT_ID`). The package stays dependency-free — literal defaults only, no `process.env`.
  - Backend `constants/plan.ts` becomes a shim: re-exports `PaymentPlans` and rebuilds the product
    IDs by layering `APPLE_IAP_*_ID` env overrides on the package defaults (preserving prior behaviour).
  - Mobile `constants/config.ts` sources the Apple IDs from the package; `constants/awards.ts`
    derives its `AWARDS` array from the package award maps, keeping only mobile-only `icon`/`color`.
- **Criterion for "belongs in the package":** a constant must be *pure domain data* **and** shared by
  more than one app. App config/secrets, UI/platform tokens, and single-app plumbing stay local.

## Consequences
- ➕ The package name now matches its contents; future readers aren't misled into expecting a
  type-only package.
- ➕ Award data and Apple IAP product IDs have a single source of truth; backend and mobile can no
  longer drift apart.
- ➕ Backend's env-override capability for product IDs is preserved unchanged.
- ➖ Wide but mechanical rename: all four apps' `package.json` deps, mobile's `file:` path, the
  backend barrel imports, lockfiles, and docs were updated. Mobile (workspace-excluded) required a
  `npm run mobile:install` to relink the renamed `file:` dep.
- ➖ ADR 0001 and older changelog entries still reference the old name `@healthbingo/types` as the
  historical record; they are intentionally left as written.

## Alternatives considered
- **Keep `@healthbingo/types`, fix only the duplication:** rejected — the user asked for the rename,
  and the name genuinely misrepresents a runtime/domain package.
- **Move the constants into `@healthbingo/utils`:** rejected — `utils` is for framework-agnostic
  *behaviour* (pure functions); plan/award data is domain *data*, and `AwardType` is derived from
  the `AwardTypes` const via `typeof`, so the const cannot be separated from the type.
