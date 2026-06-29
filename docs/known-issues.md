# Known Issues

## Post-port follow-ups (from the monorepo migration, 2026-06-19)

### 1. Installed + typechecked; native builds not run
The root install has been run (workspace apps), and `npm run mobile:install` has been run for the
mobile app. Typecheck status (as of the 2026-06-27 sync): backend `tsc --noEmit` passes; web
`astro check` clean; admin `tsc -b` passes; mobile `tsc --noEmit` reports **7 pre-existing**
app-level errors (identical to the upstream `bingo` baseline — `theme.main`, implicit `any`,
`Sound` possibly null — not introduced by the monorepo). **Still pending:**
- Native builds: iOS (`pod install` + Xcode) and Android (Gradle) have not been run here.
- A full root `npm run build` across all apps has not been re-run since the install.

### 2. Shared code now lives in `packages/*` (largely resolved)
`@healthbingo/domain` (renamed from `@healthbingo/types` on 2026-06-28) is now the single source of
truth for domain types/enums **and shared domain constants** (awards, payment plans, Apple IAP
product IDs), consumed by all four apps; the backend keeps re-export shims at its old `interfaces/`
and `constants/` paths.
**Remaining work:** `apps/admin/src/types` and `apps/mobile/src/types` still contain their own
client-side type declarations that *could* be reconciled against `@healthbingo/domain`. They were
intentionally left untouched in this pass (they may have drifted, and rewiring them is per-file
work). Migrate them incrementally; see `docs/modules/packages.md`.

### 3. Toolchain version drift across apps (managed via shared configs)
TypeScript (5.0.4 mobile / 5.3.3 backend / 5.5.3 admin / 5.6.3 web), React (19 mobile / 18 admin),
ESLint (8 backend/mobile / 9 flat admin). The versions still differ per app (npm workspaces keep
them per-package), but the **configs** are now shared where it makes sense: `@healthbingo/tsconfig`
(backend+admin) and `@healthbingo/eslint-config` (`./node` legacy for backend, `./react` flat for
admin). Mobile stays on the React Native presets. Align versions opportunistically on upgrade.

### 4. Unguarded test-trigger endpoints
`POST /api/test/advance-to-next-week`, `/api/test/send-notification-for-weigh-in`, and
`/api/test/calculate-points` invoke scheduled jobs directly and appear unauthenticated in
`routes/index.ts`. Confirm they are disabled or guarded in production.

### 5. Docs intentionally not ported
The source repo's `docs/` (root knowledge base), `apps/backend/docs/` (API/schema/dev notes:
`admin-challenge-api.md`, `bingo-card-api.md`, `payment-revenue-api.md`, `database-schema.md`,
`development-guide.md`, `requirements.md`, `services-architecture.md`, `env.example`), and the
loose admin API markdown files were **not** ported per instruction. The current `docs/` set was
authored fresh from the code and is therefore **thinner** than the originals on per-endpoint and
per-column detail (see `[UNKNOWN — needs verification]` markers in `api.md` and `data-model.md`).
~~Recreate `env.example` for the backend before running it.~~ **Resolved 2026-06-19** —
`apps/backend/.env.example` was authored from the real (gitignored) `.env` key set.

### 6. Committed secrets / native key material
- `apps/backend/.env` (real credentials) exists in the working tree. It is **gitignored** (root
  `.gitignore`), so it will not be committed — but do not change that, and treat it as sensitive.
- Mobile `google-services.json`, `GoogleService-Info.plist`, and signing keystores were carried over
  (they were committed in the source). Treat as sensitive; consider moving to secret management.
- `apps/backend/src/config/health-bingo-a4f88-firebase-adminsdk-*.json` is a Firebase **admin
  service-account private key** sitting in the source tree and is **not** gitignored — it would be
  committed on `git add`. Move it out of the tree (load via env / secret management) or add it to
  `.gitignore` before any commit.

## How to use this file
Add new issues with full context (what, where, why it matters). Remove or update entries when
resolved, and note the resolution in `docs/changelog.md`.
