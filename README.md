# HealthBingo

A health-challenge **bingo** product. Organizers create challenges; participants complete
health-related bingo tasks, log measures (e.g. weigh-ins), track progress, and earn points and
badges on a leaderboard.

This is a monorepo (npm workspaces + Turborepo) containing four apps.

## Apps

| Path | Package | Stack | Purpose |
|---|---|---|---|
| `apps/backend` | `@healthbingo/backend` | Express + TypeScript + Sequelize (PostgreSQL) | REST API — source of truth |
| `apps/admin` | `@healthbingo/admin` | Vite + React 18 + shadcn/ui | Operator dashboard |
| `apps/web` | `@healthbingo/web` | Astro 5 + Tailwind | Marketing site (healthbingo.com.au) |
| `apps/mobile` | `HealthBingo` | React Native 0.78 (React 19) | End-user mobile app |

`apps/mobile` is **not** part of the npm workspace (it needs an isolated, flat `node_modules` and
pins React 19). It installs and runs separately. See
[docs/decisions/0001-monorepo-structure.md](docs/decisions/0001-monorepo-structure.md).

## Shared packages (`packages/*`)

| Package | Purpose | Consumed by |
|---|---|---|
| `@healthbingo/domain` | Domain model: types, enums, domain constants (awards, payment plans, Apple IAP IDs) — single source of truth | backend, admin, web, mobile |
| `@healthbingo/tsconfig` | TS config presets (`base`/`node`/`react`) | backend, admin, `packages/domain`, `packages/utils` |
| `@healthbingo/eslint-config` | ESLint configs (`./node` legacy, `./react` flat) | backend, admin |
| `@healthbingo/utils` | Framework-agnostic helpers (currency, dates) | admin, mobile |

Mobile consumes packages via `file:` deps (re-run `npm run mobile:install` after a package change).
See [docs/modules/packages.md](docs/modules/packages.md).

## Prerequisites
- Node **>= 22.9.0** (`engines` floor); dev/CI pin **24.13.1** (Node 24 LTS) via [.nvmrc](.nvmrc) / [.node-version](.node-version)
- npm (workspaces)
- PostgreSQL (backend), plus credentials for Stripe, Firebase, AWS S3, Google/Apple sign-in, SMTP
- For mobile builds: Xcode/CocoaPods (iOS) and Android SDK/Gradle

## Setup

```bash
# from the repo root — installs backend, admin, web
npm install

# mobile installs separately (its own node_modules)
npm run mobile:install
```

> The backend needs an env file. Copy
> [apps/backend/.env.example](apps/backend/.env.example) to `apps/backend/.env` and fill in the
> credentials.

## Common tasks (root)

| Command | Description |
|---|---|
| `npm run dev` | Run dev servers for workspace apps (Turbo) |
| `npm run build` | Build workspace apps (Turbo, dependency-ordered) |
| `npm run lint` | Lint workspace apps |
| `npm run check` | Typecheck workspace apps |
| `npm run mobile:start` | Start Metro for the mobile app |
| `npm run mobile:android` / `npm run mobile:ios` | Run the mobile app on a device/emulator |

Per-app scripts (e.g. backend `db:migrate`, `db:seed`) run from inside each app directory.

## Deployment

Three environments map to three branches: **dev** (`dev`, local only), **stage** (`main`) and
**production** (`prod`). Merging to `main` ships stage; merging to `prod` ships production.

| App | Host | Deploy trigger |
|---|---|---|
| backend | Heroku (stage + prod apps) | Native GitHub auto-deploy on branch push |
| web / admin | Cloudflare Pages (per-env projects) | Native Git integration on branch push |
| mobile | Google Play / App Store | GitHub Actions → Fastlane — **manual only**, never on push |

GitHub Actions (`.github/workflows/ci.yml`) validates every PR/push (lint · typecheck · build).
`mobile.yml` builds and releases the app, and runs **only when you dispatch it** with a store target.
One root script per destination (each wraps `gh workflow run`, so the [GitHub CLI](https://cli.github.com)
must be installed and authenticated):

```
npm run mobile:release:testflight        # TestFlight            (main → stage config)
npm run mobile:release:play-internal     # Play internal testing (main → stage config)
npm run mobile:release:appstore          # App Store production  (prod → prod config)
npm run mobile:release:play-production   # Play production       (prod → prod config)
```

Setup, host config, and required secrets are in [docs/deployment.md](docs/deployment.md).

## Status
Ported from the previous multi-repo `bingo` project on 2026-06-19; last synced with upstream
`bingo` on 2026-06-27 (Apple IAP + Sign in with Apple). Workspace apps (backend, admin, web) are
installed and pass their typecheck, lint, and build; the mobile app is installed and typechecks
clean (0 errors, CI-enforced) — native iOS/Android builds have not been run here. Open items:
[docs/known-issues.md](docs/known-issues.md).

## Documentation
Project knowledge lives in [docs/](docs/); start with
[docs/architecture.md](docs/architecture.md). Contribution workflow and doc-maintenance rules are in
[CLAUDE.md](CLAUDE.md).
