# 0001 — Monorepo structure: npm workspaces + Turborepo, mobile excluded

- **Status:** Accepted
- **Date:** 2026-06-19

## Context
The HealthBingo product previously lived as four separate git repositories (`bingo-backend-app`,
`bingo-mobile-app`, `health-bingo-admin`, `healthbingo-web`) plus a standalone docs repo. We are
consolidating them into a single monorepo at `healthbingo/`.

Two stack realities constrain the design:
1. **React Native** (mobile) requires a flat, isolated `node_modules` and pins **React 19**.
2. The **admin** app pins **React 18**. Hoisting a single React version to a shared root would break
   one of the two.

## Decision
- Use **npm workspaces + Turborepo**. npm hoists a flat `node_modules` by default, which is
  RN-friendly and the lowest-friction migration (all apps already used npm).
- Layout: **`apps/*`** for deployables and **`packages/*`** for shared code. The shared packages
  are `@healthbingo/types`, `@healthbingo/tsconfig`, `@healthbingo/eslint-config`, and
  `@healthbingo/utils` (see `docs/modules/packages.md`). (History: the initial port scaffolded an
  empty `packages/`; a later pass briefly removed it, then it was reinstated and populated with real
  shared code — an empty `packages/` was the actual problem, not the concept.)
- **Exclude `apps/mobile` from the `workspaces` array.** It keeps its own `package-lock.json` and is
  installed/run via root `mobile:*` scripts. This isolates React 19 and preserves RN's expected
  flat module layout.
- Scope workspace package names as `@healthbingo/{backend,admin,web}`. The mobile package name stays
  `HealthBingo` (it maps to native app identity).
- **Fresh git history** — initialize a new repo; do not preserve the five original histories.
- **Port code only.** The original `docs/` trees were not carried over; the `docs/` knowledge base
  was re-authored from the ported code.

## Consequences
- ➕ Simple, RN-safe installs; per-app React/TypeScript/ESLint versions coexist.
- ➕ One Turbo task graph for backend/admin/web (`dev`/`build`/`lint`/`check`).
- ➕ `@healthbingo/types` gives domain types/enums one source of truth across all four apps.
- ➖ Mobile is workspace-excluded, so it consumes packages via `file:` deps (must re-install on
  package change; shared packages need a `prepare` build). See `docs/modules/packages.md`.
- ➖ `@healthbingo/eslint-config` must ship two presets (ESLint 8 legacy + ESLint 9 flat) because
  the apps straddle an ESLint major.
- ➖ Original per-endpoint/per-column documentation was not migrated; the new docs are thinner and
  carry explicit `[UNKNOWN — needs verification]` markers.

## Alternatives considered
- **pnpm workspaces:** stricter/faster, but pnpm's symlinked store breaks RN unless
  `node-linker=hoisted`, which also collides React 18/19 at the root. Rejected for the added
  friction given npm already worked.
- **Including mobile in the workspace:** rejected due to the React 18/19 hoisting conflict and RN
  tooling expectations.
- **Preserving git history via subtree merges:** rejected in favor of a clean fresh start.
