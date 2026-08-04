# Known Issues

Active bugs, tech debt, and flagged risks — **open items only**. Resolved issues are deleted from
this file, not archived here; their resolution lives in `docs/changelog.md` and in whichever
canonical doc now describes the behaviour. Numbering is stable per item so older changelog entries
that reference "#7" keep pointing at the right thing.

## Risks

### 6. Committed native key material (mobile)
Mobile `google-services.json`, `GoogleService-Info.plist`, and the signing keystores were carried
over from the source repo, where they were committed. Treat as sensitive; consider moving to secret
management. `apps/backend/.env` holds real credentials but is **gitignored** (root `.gitignore`) —
keep it that way.

The committed Firebase admin service-account key is **fully resolved**: the entire
`health-bingo-a4f88` project was deleted 2026-08-04, so the blob still reachable in git history is
inert, and GCP never reuses project IDs. Purging it from history is optional hygiene, not a security
action. The backend reads no key file — `config/env.ts` assembles the credential from env vars.

### 12a. Mac VDS is a single point of failure for iOS releases
No redundant self-hosted runner exists. If the Mac VDS goes offline, iOS TestFlight/App Store
deploys queue and stall silently — no monitoring or alerting is wired up. See `docs/deployment.md`.

### 16. `backend-stage` auto-deploy is coupled to mobile CI
Stage stopped auto-deploying for 8 days (2026-07-27 → 2026-08-04) and nobody noticed, because
**a blocked deploy leaves no failed release in Heroku's activity feed**. Stage was deployed by hand
and is caught up; the root cause (a failing mobile jest test) was fixed 2026-08-05, so auto-deploy
should resume. **Confirm a release actually fires on the next merge to `main`.**

The mechanism is still live and worth a deliberate decision: `backend-stage` has *"Wait for GitHub
checks to pass before deploy"* ticked, and `mobile.yml`'s `validate` job still runs on
`pull_request`. Because the promotion PR is `head=main → base=prod`, its checks attach to **`main`'s
HEAD** — the exact commit `backend-stage` deploys. So **whenever a `main → prod` promotion PR
includes `apps/mobile/**` changes, a red mobile `validate` blocks the backend from deploying to
stage.** Native builds are not involved (they are `workflow_dispatch`-only). Options:

- Scope Heroku's check-waiting to the `CI` workflow alone — cleanest, if the integration supports
  per-workflow selection.
- Accept mobile as a deploy gate on purpose, and treat a red mobile check as release-blocking.
- Untick "Wait for GitHub checks to pass" — blunt, discards a guard that protects prod.

Regardless of the choice, **add a check that stage's deployed SHA matches `origin/main`** — the
silence is what made this cost eight days.

**Diffing stage vs prod schemas, if needed again:** local `psql` is not installed, so
`heroku pg:psql` is unavailable. Pull `DATABASE_URL` per app (`heroku config:get DATABASE_URL -a
<app>`) and query `information_schema.columns`, `information_schema.table_constraints` +
`key_column_usage`, and `pg_indexes` through the `pg` driver, emitting sorted per-object lines for a
plain text diff. A full diff on 2026-08-04 found **zero divergences** across 15 tables / 174 columns
/ 43 constraints / 45 indexes.

## Tech debt

### 7. File-size budget violations
Files exceeding the CLAUDE.md budgets (UI ≤300 lines, logic ≤200). None are bugs — they are
behaviour-preserving split candidates. Vendored shadcn `apps/admin/src/components/ui/*` are
**exempt** (third-party generated — see `conventions.md`). Split incrementally, one file per change,
with a typecheck/build after each.

- **Backend** (`src/`, ≤200): `controllers/challenge.controller.ts` (649),
  `controllers/user.controller.ts` (429), `controllers/adminChallenge.controller.ts` (419),
  `services/firebase.service.ts` (386), `controllers/auth.controller.ts` (370),
  `controllers/payment.controller.ts` (367), `services/email.service.ts` (349).
- **Admin** (`src/pages`, ≤300): `ChallengeManagement.tsx` (445), `Revenue.tsx` (~390),
  `PromoCodeManagement.tsx` (354). These carry tangled page state, so they were excluded from the
  "safe files only" pass.
- **Mobile** (`src/`, UI ≤300 / logic ≤200): `screens/play-challenge/Chat.tsx` (535),
  `screens/play-challenge/Leaderboard.tsx` (478), `screens/create-challenge/PayChallenge.tsx` (477),
  `screens/play-challenge/Bingo.tsx` (447), `screens/create-challenge/CardSetup.tsx` (446),
  `services/sound.service.ts` (341), `hooks/useAuth.ts` (266). Mobile cannot be visually verified
  without a native build, so its component splits stay deferred.

Line counts are approximate at audit time — re-measure before splitting.

### 8. Duplicate `DurationSelector` (mobile — deferred)
`components/challenge/DurationSelector.tsx` (create flow, used by
`screens/create-challenge/DefineChallenge.tsx`) and
`components/play-challenge/DurationSelector.tsx` (edit flow, used by
`components/play-challenge/EditChallengeForm.tsx`) are near-duplicate steppers. Consolidation was
deferred: the prop contracts have diverged (`maxDuration` + `(n:number)=>void` vs `maxWeeks` +
`(increment:boolean)=>void`) **and** the visual designs differ (create shows a bold title +
description; edit shows a compact secondary label). Merging is not purely behaviour-preserving and
mobile cannot be visually verified without a native build. If unified, use a `variant` prop to
preserve both appearances and update the single edit-flow caller.

### 2. Client-side types not reconciled with `@healthbingo/domain`
`apps/admin/src/types` and `apps/mobile/src/types` still declare their own client-side types that
could be reconciled against `@healthbingo/domain` (the single source of truth for domain
types/enums and shared constants). Left untouched deliberately — they may have drifted, and
rewiring is per-file work. Migrate incrementally; see `docs/modules/packages.md`.

### 3. Toolchain divergence across apps
TypeScript is unified at `^5.6.3` across every workspace member; **mobile stays at `5.0.4`**
(RN-locked). Still genuinely divergent, because npm workspaces keep these per-package: **React**
(19 mobile / 18 admin) and **ESLint** (8 backend/mobile / 9 flat admin). Configs are shared where it
makes sense — `@healthbingo/tsconfig` (backend + admin), `@healthbingo/eslint-config` (`./node` for
backend, `./react` flat for admin); mobile stays on the React Native presets. Align opportunistically
on upgrade.

### 12b. `packages/*` tsconfigs duplicate the shared preset
`packages/domain/tsconfig.json` and `packages/utils/tsconfig.json` duplicate the same compiler
options inline instead of extending `@healthbingo/tsconfig/node.json`, which `apps/backend` correctly
does. Worth a future refactor session.

### 12c. Dead `apps/admin/Procfile`
Contains `web: npm start` from when admin was Heroku-hosted. Admin now deploys to **Cloudflare
Pages**, so the file is dead. Remove it (and drop admin's `serve`/`start` Heroku assumption) in a
cleanup pass.

### 12d. Node 24 first-deploy smoke test
`.nvmrc` / `.node-version` pin `24.13.1` with `engines.node >=22.9.0` across all members. `check` and
`lint` pass locally, but the first Cloudflare Pages + Heroku-24 deploy should still be smoke-tested
on a branch to confirm both build images resolve Node 24. See `docs/deployment.md`.

### 11. Minor cleanups (verified during doc passes — batch into one session)
- **Payment activation re-posts the weigh-in message.** `challengeActivation.service` has no
  first-activation guard, so a duplicate `ACTIVE` activation (e.g. a Stripe webhook retry) re-posts
  the weight-log system message + push. Gate the message on first activation.
- **Dead mobile function.** `apps/mobile/src/services/firebase-chat.service.ts`
  `writeMessageNotification` is exported but never called — the backend writes all RTDB stubs via its
  own `firebaseService.writeMessageNotification`. Remove the mobile copy.
- **Inlined magic UUID.** The weight-loss category id `a35c47e9-…` is a named constant in
  `challengeActivation.service` but **inlined** in `challenge.controller.createChallenge` and
  `leaderboard.controller`. Centralize into one shared constant.
- **Web: broken Open Graph image.** `apps/web/src/config/site.ts` sets
  `ogImage: '/og-default.png'`, but no such file exists in `apps/web/public/` — social-share previews
  404. Add the asset or repoint `SITE.ogImage`.
- **Web: dead hero asset.** `apps/web/src/assets/hero-app.png` is no longer imported anywhere (the
  hero switched to `public/hero-reel.mp4` + `hero-poster.png`). Delete it.

### 1. Mobile typecheck baseline
`cd apps/mobile && npx tsc --noEmit` reports **7 pre-existing** app-level errors (`theme.main`,
implicit `any`, `Sound` possibly null) — identical to the upstream `bingo` baseline, not introduced
by the monorepo. Backend `tsc --noEmit`, web `astro check`, and admin `tsc -b` are all clean. A full
root `npm run build` across all workspace apps has not been re-run recently.

## How to use this file
Add open issues with enough context to act on: what, where, why it matters. When an issue is
resolved, **delete its entry** and record the resolution in `docs/changelog.md` — plus the canonical
doc that now owns the behaviour (`deployment.md`, `api.md`, the relevant `modules/*.md`, …). Do not
keep resolved issues here; a reader must be able to trust that everything in this file is live.
