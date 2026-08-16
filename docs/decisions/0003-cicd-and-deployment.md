# 0003 — CI/CD pipeline and deployment topology

- **Status:** Accepted — *amended 2026-08-04 (mobile trigger, see below)*
- **Date:** 2026-07-09

## Context
The monorepo had no CI and no documented deployment topology (`architecture.md` carried an
`[UNKNOWN]` marker). We needed to ship four apps across three environments — **dev** (local only),
**stage** (testers), **production** (real users) — driven by three long-lived branches: `dev`,
`main` (→ stage), `prod` (→ production).

Hosting was already partly implied by the code: the web app ships a Cloudflare Pages Function, and
the backend is an Express server suited to Heroku. Mobile ships to Google Play and the App Store,
which have no Git integration and require Fastlane.

## Decision
- **CI platform: GitHub Actions.**
- **Backend → Heroku**, **web + admin → Cloudflare Pages**, deployed by each host's **native Git
  integration** (dashboard-configured), not by Actions. Actions only runs a **validation gate**
  (lint / typecheck / build) so `main`/`prod` are green before the host auto-deploys them.
- **Mobile → Google Play / App Store via GitHub Actions + Fastlane** — here Actions *is* the deploy
  mechanism. `main` ships to Play internal + TestFlight (`beta` lane); `prod` ships to Play
  production + App Store (`release` lane). The workflow calls Fastlane lanes; the Fastfile is
  authored separately.
  > **Amendment 2026-08-04 — mobile is no longer push-triggered.** The branch→store mapping above
  > was replaced by an explicit manual `workflow_dispatch` with a `target` input
  > (`ios-testflight` · `android-internal` · `ios-appstore` · `android-production`), each selecting
  > one platform job and its lane. Rationale: unlike backend/web/admin, a store upload is
  > irreversible per build number and consumes a review slot, and the two platforms are routinely
  > released on different cadences — so every mobile merge auto-firing two store uploads was the
  > wrong default. The lane↔env binding (`beta`→stage, `release`→prod) is unchanged. Everything
  > else in this ADR still holds.
- **Separate targets per environment:** two Heroku apps and four Cloudflare Pages projects
  (web/admin × stage/prod), so stage and production are fully isolated. `dev` has no hosted target.
- **Branch → env mapping:** merge to `main` = deploy stage; merge to `prod` = deploy production;
  `dev` never deploys.

## Alternatives considered
- **Actions drives all deploys (wrangler / Heroku CLI / Fastlane with secrets in-repo).** Rejected
  for backend/web/admin: the native Git integrations are simpler to operate and keep deploy config
  in the provider dashboards. Kept for mobile only, where no Git integration exists.
- **Single env-scoped targets** (one Heroku app with pipeline stages; Cloudflare
  production-vs-preview). Rejected in favour of full stage/production isolation.

## Consequences
- Deploy configuration for backend/web/admin lives in the Heroku and Cloudflare dashboards, not in
  the repo — the repo holds only the `Procfile`, `heroku-postbuild` script, and the CI/mobile
  workflows. `docs/deployment.md` is the canonical record of the dashboard setup.
- The CI lint gate is blocking and the backend had 36 lint errors at decision time, so CI was red
  until that debt was cleared.
- Heroku's `release`-phase migration depends on a devDependency (`sequelize-cli`), so the Heroku apps
  must set `NPM_CONFIG_INCLUDE=dev`.
- A legacy `apps/admin/Procfile` predated this decision (admin deploys to Cloudflare Pages, not
  Heroku); it was removed 2026-08-05 along with admin's `start` script and `serve` dependency.

## Amendment — 2026-08-16: two Consequences no longer hold
- **Lint debt is cleared**; the CI gate is green. The bullet above is decision-time context only.
- **`NPM_CONFIG_INCLUDE=dev` is no longer required.** `sequelize-cli` moved out of devDependencies on
  2026-07-22 so it survives Heroku's post-build devDep pruning; setting the var is harmless but
  unnecessary. `docs/deployment.md` is authoritative.

See `docs/deployment.md` for the operational detail.
