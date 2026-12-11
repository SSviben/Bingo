# Architecture

## Overview

HealthBingo is a health-challenge **bingo** product delivered as four applications in a single
npm-workspaces + Turborepo monorepo. A shared REST backend is the single source of truth; the
admin dashboard and the mobile app are its primary clients. The marketing website is static and
reads the backend only while it builds (blog posts).

```
                          ┌──────────────────────────┐
                          │   apps/backend            │
                          │   @healthbingo/backend    │
                          │   Express + Sequelize     │
                          │   PostgreSQL  ◀── models  │
                          └─────────┬────────┬────────┘
                                    │ REST   │ REST
                  ┌─────────────────┘        └──────────────────┐
                  │                                              │
        ┌─────────▼──────────┐                       ┌───────────▼─────────┐
        │ apps/admin         │                       │ apps/mobile         │
        │ @healthbingo/admin │                       │ HealthBingo (RN)    │
        │ React 18 + shadcn  │                       │ React Native 0.78   │
        └────────────────────┘                       └─────────────────────┘

        ┌────────────────────┐     (static — reads blog posts from the backend at build time)
        │ apps/web           │
        │ @healthbingo/web   │     Astro marketing/landing site
        └────────────────────┘
```

External services the backend integrates with: **PostgreSQL** (Sequelize), **Stripe** (payments),
**Firebase / FCM** (push + realtime chat data), **AWS S3** (media uploads),
**Google & Apple** sign-in, and **SMTP** (Nodemailer email).

## The four apps

### `apps/backend` — `@healthbingo/backend`
Express 4 + TypeScript + Sequelize 6 REST API. Layered as
`routes → controllers → services → models`. Boots in `src/index.ts`: Helmet/CORS/compression,
JSON body parsing (10 mb), Morgan logging, a global rate limiter, then mounts all routes under
`/api`, then `notFoundHandler` + `errorHandler`. On startup it calls `setupDatabase()` and
`startJobScheduler()` (node-cron jobs). Node is pinned to **24.13.1** (`engines` floor `>=22.9.0`).

### `apps/admin` — `@healthbingo/admin`
Vite + React 18 + TypeScript single-page app using shadcn/ui (Radix + Tailwind), React Router,
and TanStack Query. Authenticated dashboard for operators: user management, challenge management,
bingo-card management, pricing tiers, revenue, and the website blog. All routes except
`/login` are wrapped in a `ProtectedRoute`.

### `apps/web` — `@healthbingo/web`
Astro 5 marketing/landing site (healthbingo.com.au) with Tailwind. Static pages: home, FAQ,
support, privacy, terms, 404, and a blog whose posts are fetched from the backend at build time
(`docs/features/blog.md`). No backend calls from the browser.

### `apps/mobile` — `HealthBingo`
React Native 0.78 (React 19) app, TypeScript, Zustand for state, React Navigation. Native modules
for Firebase (app/database/messaging), Google & Apple auth, Stripe, image picker, sound, and
vector icons. Talks to the backend over REST via `src/services/*`. **Excluded from the npm
workspace** (see ADR `docs/decisions/0001-monorepo-structure.md`).

## Data flow

1. Mobile/admin authenticate against `POST /api/auth/*` (email, Google, or Apple) → receive a JWT.
2. Authenticated clients call REST endpoints under `/api/*`; the backend validates (Joi schemas in
   `src/schemas`), runs business logic in `src/services`, and persists via Sequelize models.
3. Payments flow client → backend → Stripe; Stripe state is reconciled back onto `Payment`/`Challenge`.
4. Push notifications and challenge chat use Firebase/FCM; the backend sends via `firebase-admin`,
   the mobile app receives via `@react-native-firebase/messaging` and reads chat from RTDB.
5. Scheduled `node-cron` jobs (`src/jobs`) run once daily (`Australia/Sydney`): calculate points,
   advance challenge weeks, expire elapsed challenges, move challenges to `finishing`, and send
   weigh-in + auto-rollover reminders. A subset is exposed as manual `POST /api/test/*` triggers.

## Dependency graph

- `apps/admin` → `apps/backend` (REST, runtime only)
- `apps/mobile` → `apps/backend` (REST, runtime only)
- `apps/web` → `apps/backend` (REST, **build time only** — blog posts and their images)
- `apps/*` → `packages/*` (shared code; see `docs/modules/packages.md`):
  - `@healthbingo/domain` ← backend, admin, web, mobile
  - `@healthbingo/tsconfig` ← backend, admin
  - `@healthbingo/eslint-config` ← backend, admin
  - `@healthbingo/utils` ← admin, mobile

`@healthbingo/domain` is the single source of truth for domain types/enums and shared domain
constants (awards, payment plans, Apple IAP product IDs); the backend keeps thin re-export shims at
its old `interfaces/` and `constants/` paths (the latter layering env overrides on the package's
canonical defaults). Mobile (workspace-excluded) consumes packages via `file:` deps. See ADRs
`docs/decisions/0001-monorepo-structure.md` and `docs/decisions/0002-rename-types-to-domain.md`.

## Build & task orchestration

Turborepo (`turbo.json`) defines `build` (with `^build` dependency ordering), `dev`, `lint`, and
`check`. Backend `db:*` scripts are app-local and intentionally outside the Turbo graph. The mobile
app is driven through root `mobile:*` scripts, not Turbo.

## Deployment & CI/CD

Three environments map to three branches: **dev** (`dev`, local only), **stage** (`main`), and
**production** (`prod`). Merging to `main` ships stage; merging to `prod` ships production.

- **backend → Heroku**, **web + admin → Cloudflare Pages** — deployed by each host's native Git
  integration (separate targets per env). GitHub Actions (`.github/workflows/ci.yml`) only validates
  (lint / typecheck / build) to gate merges; it does not deploy these.
- **mobile → Google Play / App Store via GitHub Actions + Fastlane** (`.github/workflows/mobile.yml`):
  **manual `workflow_dispatch` only** — no push trigger. One `target` input picks the store:
  `ios-testflight`, `android-internal`, `ios-appstore`, `android-production`.

Repo-side deploy artifacts: root `Procfile` + `heroku-postbuild` (backend on Heroku). Everything
else is dashboard-configured. Full detail in `docs/deployment.md`; rationale in
`docs/decisions/0003-cicd-and-deployment.md`.

