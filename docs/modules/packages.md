# Module: shared packages (`packages/*`)

Workspace-internal packages under `packages/`, consumed by the apps. Backend/admin/web link them
through npm workspaces; **mobile is workspace-excluded and consumes them via `file:` deps** (so it
must be re-installed when a package changes, and the package's `prepare` build must have produced
`dist/`).

| Package | Kind | Build | Consumed by |
|---|---|---|---|
| `@healthbingo/domain` | Domain model: types, enums, domain constants (awards, payment plans, Apple IAP IDs) | tsc → `dist` (has runtime enums + const maps) | backend, admin, web, mobile |
| `@healthbingo/tsconfig` | TS config presets (`base`/`node`/`react`) | none (JSON) | backend, admin |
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

## `@healthbingo/tsconfig`
`base.json` (safe common options) → `node.json` (backend, CommonJS/strict) and `react.json`
(admin, Vite/bundler). Presets mirror each app's prior options exactly, so adopting them is
behavior-neutral. Web keeps Astro's preset; mobile keeps the React Native preset.

## `@healthbingo/eslint-config`
Two entry points because the apps straddle an ESLint major:
- `./node` — ESLint 8 **legacy** config (backend). Backend's `.eslintrc.js` extends it.
- `./react` — ESLint 9 **flat** config (admin). Admin's `eslint.config.js` re-exports it.
Plugins remain the consuming apps' own deps (resolved via workspace hoisting). Mobile stays on
`@react-native` and does not use this package.

## `@healthbingo/utils`
Pure, dependency-free helpers: `formatCurrency`/`formatNumber`/`formatPercent` (default `en-AU`),
and `DAYS_OF_WEEK`/`getDayOfWeekIndex`/`formatCountdown`. Mobile's `src/utils/date.utils.ts`
re-exports the pure day/countdown helpers from here (its `moment-timezone` functions stay local).
Admin may adopt `formatCurrency` for its inline revenue formatting.

## Adding a new shared package
1. `packages/<name>/package.json` with name `@healthbingo/<name>`, `private: true`.
2. If it ships runtime code, give it a `build` (tsc → `dist`) and a `prepare` script (so `file:`
   consumers like mobile build it on install). Type/JSON-only packages need no build.
3. Add it to the consuming app's `dependencies` (`"*"` for workspace apps; `file:../../packages/<name>`
   for mobile).
