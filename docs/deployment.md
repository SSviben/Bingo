# Deployment & CI/CD

How the four apps are validated and shipped across the three environments.

## Environments


| Env            | Purpose                             | Git branch | Deploys automatically?             |
| -------------- | ----------------------------------- | ---------- | ---------------------------------- |
| **dev**        | Development; identical to local.    | `dev`      | No — local only, no hosted target. |
| **stage**      | Testers (QA, internal, TestFlight). | `main`     | Yes — on merge to `main`.          |
| **production** | Real users.                         | `prod`     | Yes — on merge to `prod`.          |


Flow of change: develop on `dev` → merge to `main` (ships **stage**) → merge to `prod` (ships **production**).

## App → hosting map


| App            | Host                    | stage target               | production target           | Deploy trigger                                         |
| -------------- | ----------------------- | -------------------------- | --------------------------- | ------------------------------------------------------ |
| `apps/backend` | Heroku                  | Heroku app (stage)         | Heroku app (prod)           | Heroku GitHub integration, auto-deploy on branch push  |
| `apps/web`     | Cloudflare Pages        | Pages project (stage)      | Pages project (prod)        | Cloudflare Git integration, auto-deploy on branch push |
| `apps/admin`   | Cloudflare Pages        | Pages project (stage)      | Pages project (prod)        | Cloudflare Git integration, auto-deploy on branch push |
| `apps/mobile`  | Google Play / App Store | Play internal + TestFlight | Play production + App Store | GitHub Actions → Fastlane                              |


**Topology decision:** separate targets per env (isolated stage and production). See
`docs/decisions/0003-cicd-and-deployment.md`.

**Division of responsibility:** for backend/web/admin, the actual deploy is driven by the host's
**native Git integration** (configured in each provider's dashboard, not in this repo). GitHub
Actions only **validates** (lint / typecheck / build) to gate merges. For mobile, GitHub Actions +
Fastlane **is** the deploy mechanism (stores have no Git integration).

**Node version:** pinned in `.node-version` (currently `24.13.1`, Node 24 LTS), the single source of
truth read by Cloudflare Pages, local asdf/nvm, and both CI workflows (`node-version-file`). It must
satisfy `packageManager` (`npm@11.8.0` requires Node `^20.17.0 || >=22.9.0`) — `engines.node` is set
to `>=22.9.0` on **every workspace member** (root, backend, admin, web, `packages/domain`,
`packages/utils`) plus `apps/mobile`, so all consumers declare the same floor. Heroku reads
`engines`, not `.node-version`; bump both together. Bumping just one caused the first Cloudflare
build to fail on `EBADENGINE` (Node 20.16.0 vs npm 11.8.0). **First deploy on 24 should be smoke-
tested on a branch** to confirm the Cloudflare Pages build image and Heroku-24 stack both resolve
Node 24.

---

## GitHub Actions

### `.github/workflows/ci.yml` — validation gate

- **Triggers:** `pull_request` and `push` to `dev`, `main`, `prod`.
- **Job `validate`** (ubuntu, Node from `.node-version`): `npm ci` → `npm run lint` → `npm run check`
(all three workspace apps: backend `tsc --noEmit` + web `astro check` + admin `tsc -b`) →
`npm run build`. Admin now defines its own `check` script (`tsc -b`), so it is covered by the root
`npm run check` fan-out — the previously separate post-build admin typecheck step has been removed.
- Purely advisory to the hosts — it does not deploy. Its role is to keep `main`/`prod` green before
the host auto-deploys them.
- **Known blocker:** `npm run lint` currently fails on **36 pre-existing backend errors** (28
auto-fixable). The gate is intentionally blocking, so CI stays red until that debt is cleared —
see `docs/known-issues.md`.

### `.github/workflows/mobile.yml` — mobile build & release

- **Triggers:**
  - `pull_request` touching `apps/mobile/`** → `validate` job (lint + jest).
  - `push` to `main`/`prod` touching `apps/mobile/**` → `android` + `ios` deploy jobs.
  - `workflow_dispatch` with a `track` input (`beta`/`release`) for manual releases.
- **Lane selection:** `prod` (or manual `release`) → Fastlane `release` lane (Play production /
App Store); otherwise → `beta` lane (Play internal / TestFlight).
- **Path filter rationale:** mobile store builds run only when `apps/mobile/`** changes, to avoid
burning build numbers on backend/web-only merges. Use `workflow_dispatch` to force a build.
- The workflow **calls** Fastlane lanes; it does **not** define them. The Fastlane setup
(`apps/mobile/fastlane/Fastfile` + `Appfile`, signing) is authored separately. Expected lane
contract:
  - `fastlane android beta` / `fastlane android release`
  - `fastlane ios beta` / `fastlane ios release`

### Required GitHub secrets (mobile)


| Secret                             | Used by | What it is                              |
| ---------------------------------- | ------- | --------------------------------------- |
| `GOOGLE_PLAY_JSON_KEY_BASE64`      | android | Base64 of the Play service-account JSON |
| `ANDROID_KEYSTORE_BASE64`          | android | Base64 of the upload keystore           |
| `ANDROID_KEYSTORE_PASSWORD`        | android | Keystore password                       |
| `ANDROID_KEY_ALIAS`                | android | Signing key alias                       |
| `ANDROID_KEY_PASSWORD`             | android | Signing key password                    |
| `APP_STORE_CONNECT_API_KEY_ID`     | ios     | App Store Connect API key ID            |
| `APP_STORE_CONNECT_API_ISSUER_ID`  | ios     | App Store Connect issuer ID             |
| `APP_STORE_CONNECT_API_KEY_BASE64` | ios     | Base64 of the `.p8` API key             |
| `MATCH_GIT_URL`                    | ios     | Git repo holding `match` certificates   |
| `MATCH_PASSWORD`                   | ios     | `match` encryption passphrase           |
| `MATCH_GIT_BASIC_AUTHORIZATION`    | ios     | Base64 `user:token` for the match repo  |


The Fastfile reads these from the environment; adjust the names in `mobile.yml` if the Fastfile
expects different ones.

---

## Backend — Heroku (native Git integration)

Two Heroku apps (stage + production). Each connects to GitHub via **Deploy → GitHub → Automatic
deploys**, stage app watching `main`, production app watching `prod`.

**Repo artifacts (already in place):**

- `Procfile` (repo root):
  - `web: npm run start --workspace=@healthbingo/backend` — runs the compiled backend.
  - `release: npm run db:migrate --workspace=@healthbingo/backend` — runs Sequelize migrations on
  each release.
- `heroku-postbuild` script (root `package.json`): `turbo run build --filter=@healthbingo/backend...`
— builds only the backend and its workspace deps (`@healthbingo/domain`, `@healthbingo/tsconfig`),
not admin/web.

**Dashboard setup per app:**

1. Buildpack: `heroku/nodejs`.
2. Add-on: Heroku Postgres (provides `DATABASE_URL`; the backend's `src/database/config.js` reads it
  and enables SSL in `production`).
3. Config vars: `NODE_ENV=production`, `NPM_CONFIG_INCLUDE=dev`, plus the backend's app secrets
  (Stripe, Firebase, JWT, Apple, etc. — see `apps/backend/.env.example`).
  - **`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`** must all be set —
    the admin credential (`env.firebaseServiceAccount`) is built from these three env vars in
    `config/env.ts`; no key file is shipped or read. Copy the values from the service-account JSON;
    in `FIREBASE_PRIVATE_KEY` keep the literal `\n` escapes (they are converted back to newlines at runtime).
  - `**NPM_CONFIG_INCLUDE=dev` is required:** the `release` phase runs `sequelize-cli`, which is a
  backend **devDependency**. Without this var Heroku prunes devDeps after build and the release
  migration fails. See `docs/known-issues.md`.
4. Because the backend uses npm workspaces, Heroku installs and builds from the **repo root** (do
  not set a subdirectory); the `Procfile` and `heroku-postbuild` target the backend workspace.

---

## Web & Admin — Cloudflare Pages (native Git integration)

Four Pages projects total: `web-stage`, `web-prod`, `admin-stage`, `admin-prod`. Each connects to
the GitHub repo with its **Production branch** set to `main` (stage projects) or `prod` (prod
projects).

**Build settings per project (monorepo — build from repo root):**


| Project            | Build command         | Output directory  |
| ------------------ | --------------------- | ----------------- |
| web (stage/prod)   | `npm run web:build`   | `apps/web/dist`   |
| admin (stage/prod) | `npm run admin:build` | `apps/admin/dist` |


- Leave **Root directory** at the repo root so npm workspaces resolve (`@healthbingo/domain`,
`@healthbingo/utils`).
- The web app's `apps/web/functions/` (Sign in with Apple callback relay) deploys automatically as a
Cloudflare Pages Function — no extra config.
- Per-env values (API base URL, client IDs, etc.) are set as Pages **environment variables** in each
project.

---

## Branch & first-time setup checklist

1. Create the GitHub remote and push `main`.
2. Create `dev` and `prod` branches from `main`.
3. Add the mobile secrets (table above) under repo **Settings → Secrets and variables → Actions**.
4. Create the two Heroku apps + Postgres add-ons; wire GitHub auto-deploy (`main`→stage,
  `prod`→production); set config vars incl. `NPM_CONFIG_INCLUDE=dev`.
5. Create the four Cloudflare Pages projects with the build settings above and per-env variables.
6. Author `apps/mobile/fastlane/{Fastfile,Appfile}` with the four lanes the workflow calls.
7. Clear the backend lint debt so the CI gate goes green.

