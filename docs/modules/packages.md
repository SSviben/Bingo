# Module: shared packages (`packages/*`)

Workspace-internal packages under `packages/`, consumed by the apps. Backend/admin/web link them
through npm workspaces; **mobile is workspace-excluded and consumes them via `file:` deps** (so it
must be re-installed when a package changes, and the package's `prepare` build must have produced
`dist/`).

| Package | Kind | Build | Consumed by |
|---|---|---|---|
| `@healthbingo/types` | Domain types, enums, award constants | tsc → `dist` (has runtime enums) | backend, admin, web, mobile |
| `@healthbingo/tsconfig` | TS config presets (`base`/`node`/`react`) | none (JSON) | backend, admin |
| `@healthbingo/eslint-config` | ESLint configs (`./node` legacy, `./react` flat) | none | backend, admin |
| `@healthbingo/utils` | Framework-agnostic helpers (currency, dates) | tsc → `dist` | admin, mobile |

## `@healthbingo/types`
Single source of truth for domain shapes. Seeded from the backend's former `src/interfaces/*` plus
the award constants (formerly `backend/src/constants/awards.ts`). Because it exports **enums**
(`ChallengeStatus`, `Role`, `BingoTaskStatus`, …) and `const` award maps, it is a **built** package
(not type-only).

- **File naming:** one flat module per domain, no suffix (`bingoCard.ts`, `challenge.ts`, `user.ts`,
  `awards.ts`, …). The old backend `*.interface.ts` suffix was dropped here because these files hold
  enums and `const` maps, not only interfaces; `index.ts` is the barrel that re-exports every module.
- Consumers import from the package **root** (`@healthbingo/types`) only — never deep paths — so the
  internal module names are free to change without rippling into the apps.

- Backend exposes the package through a single barrel, `src/interfaces/index.ts` (plus
  `src/constants/awards.ts`); all backend modules import domain types from `../interfaces`.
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
