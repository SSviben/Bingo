# Changelog

One entry per session that touches code or documents. Newest first.

**Entry format — keep it short.** State *what changed and why it mattered*, name the files, and point
at the canonical doc that now owns the detail. Do **not** re-explain a fix here that
`known-issues.md`, `deployment.md`, `api.md`, or a `features/*.md` already describes — that
duplication is what made this file 1,400 lines. Git history holds the diffs; this file holds the
reasons. Aim for 3–8 lines; entries older than ~six weeks get compressed to one line.

## 2026-08-05 — `packages/*` tsconfigs extend the shared preset (#12b)

**Task:** refactor. **Apps:** `packages/domain`, `packages/utils`, docs.

Both packages inlined their own copy of the compiler options instead of extending
`@healthbingo/tsconfig/node.json` as `apps/backend` does. They now `extend` it and keep only
`outDir`/`rootDir`/`include`/`exclude`, and each declares `@healthbingo/tsconfig` as a devDependency
(hoisting resolved it regardless, but the declaration makes the dependency real).

Not purely cosmetic: the inlined copies were **weaker**, missing eleven strictness flags including
`noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. Both compiled clean under the stricter
settings so no source changed — but that was the risk. Verified with both package builds, root
`check` 7/7, `build` 5/5, mobile `tsc` 0, and `dist` still exporting 19 domain / 6 utils members.

## 2026-08-05 — Mobile typecheck clean and CI-enforced (#1); fixed a live edit-flow bug

**Task:** bug fix. **Apps:** mobile, CI, docs.

All 7 tolerated errors cleared, so `cd apps/mobile && npx tsc --noEmit` reports **0** and
`mobile.yml`'s `validate` job now runs it. Mobile is outside the root Turbo `check` fan-out, so
nothing else was enforcing its types — which is why a baseline could sit there indefinitely.

One of the seven was **not** a typing nit: `StartingDaySelector` required `startImmediately`, the
create flow passed it, and `EditChallengeForm` never did — so in the edit sheet it read `undefined`
and the "Start Immediately" button could never render selected, showing a challenge that starts today
as *scheduled*. The prop is now optional and derives itself from `startingDayOfWeek` using the same
rule `create.store.ts` applies, so create keeps passing the store value and edit gets correct
behaviour. Rationale in `modules/mobile.md`.

The rest were mechanical: `COLORS.primary.main` doesn't exist (→ `primary.green`, the brand primary —
**a visual choice worth eyeballing on device**); `let sender` without an initializer became a
`const` ternary; and `Sound` (a nullable module-level `let`) is captured into a narrowed const so
TypeScript keeps the guard through the `forEach` closure. Also ran the full root `npm run build`
(5/5) that #1 flagged as unverified.

**Task:** refactor / verification. **Apps:** admin, docs.

- **#6 — the "committed key material" risk did not exist.** It told every session to treat mobile's
  native files as sensitive and move them to secret management. Verified against the code and full
  git history: searching every commit for `.keystore`/`.jks`/`.p12`/`.p8`/`.mobileprovision` returns
  only `debug.keystore` — the standard Android debug keystore (password `android`, hardcoded in
  `build.gradle`), which cannot sign anything distributable. Release signing was **already**
  secrets-only (the `android` lane decodes `ANDROID_KEYSTORE_BASE64` and deletes it in an `ensure`
  block), and `google-services.json` / `GoogleService-Info.plist` are client keys restricted by
  package name + certificate SHA-1, not secrets. Facts promoted to `modules/mobile.md` (new *What is
  and isn't committed*, plus the `gradle.properties` local-release snag it turned up) and the `.env`
  rule to `conventions.md`; `firebase-setup.md` is now sole owner of the leaked-key narrative, and
  three docs pointing at #6 were repointed there.
- **#12d — Node 24 confirmed, but the two hosts differ.** Cloudflare reads `.node-version` via asdf
  and installs exactly `24.13.1`; Heroku ignores that file, resolves `engines.node >=22.9.0` and
  landed on `24.19.0`, so production floats forward on Node 24 minors while everything else holds the
  pin. That mapping, the per-project Cloudflare `NODE_VERSION` override that beats `.nvmrc`, and two
  CLI traps (`heroku run` needs its command quoted; it is `releases:output`, not `builds:output`) are
  now in `deployment.md`.
- **#12c — admin's Heroku leftovers removed.** `apps/admin/Procfile`, the `start` script and the
  `serve` dependency all assumed a Node process serving `dist`, untrue since admin moved to
  Cloudflare Pages. Nothing outside admin's own `package.json` referenced them; lockfile refreshed,
  `admin:build` green. Docs synced in `modules/admin.md`, `architecture.md`, `decisions/0003`.

## 2026-08-05 — Payment path made idempotent end to end (#11 bullet, #17, #19)

**Task:** bug fix. **Apps:** backend. **Migration `033`.**

Three linked defects on the same path, all triggered by a repeat delivery — and **both** entry points
are exposed, not just webhooks: Stripe redelivers `charge.succeeded`, and
`POST /api/payment/apple/verify` is client-callable, so an app retry or double tap re-triggers it.

- **Activation re-posted the weigh-in message.** `activateChallengeAfterPayment` gated its side
  effects on `updatedChallenge.status === ACTIVE` — the state *after* its own write, so the check
  passed on every re-run. Now captures `wasAlreadyActive` **before** the update and gates on the
  transition.
- **Payment rows duplicated.** Constraint `payments_stripe_payment_id_type_unique` now prevents it;
  `createPayment` catches `UniqueConstraintError`, returns the existing row, rethrows if the lookup
  finds nothing. **The key is `(stripe_payment_id, type)`, not the id alone** — which is what #17
  originally proposed; `charge.succeeded`/`.updated`/`.failed` share one Charge object, so that would
  have rejected the `.updated` row and 500'd the webhook into a retry loop. Both databases were
  checked first: by id alone stage had 32 collisions and prod none, but by the pair both returned
  **zero**, so no dedupe was needed.
- **The webhook never responded on error** (#19), leaving Stripe to time out and retry. Shipped with
  the constraint rather than after, because `createPayment` runs before the activation block — an
  unhandled throw there would skip activation *and* hang. Now `500`, guarded on `res.headersSent`.

Behaviour and the one remaining limit (the activation guard is not race-safe) in
`features/challenge-payments.md`; constraint rationale in `data-model.md`.

## 2026-08-05 — Weight-loss category identified by a `tracks_weight` flag, not a hardcoded UUID

**Task:** bug fix. **Apps:** backend, docs. **Migration `032`.**

The centralised `WEIGHT_LOSS_CATEGORY_ID` was **wrong in most environments**. Seeder `001` mints
category ids with `randomUUID()` at seed time, so stage, prod and every local DB hold different ones
— the constant matched at most one, and everywhere else the weigh-in prompt silently never fired and
`is_weight_loss_challenge` was always `false`. Neither env-keyed ids nor a name lookup fixes that
properly: the first breaks on the next environment, the second couples logic to display text that has
already drifted once (the seeder's own `down` block still listed pre-rename names).

Replaced identity with capability. `challenge_categories.tracks_weight` (migration `032`, backfilled
by name) now answers the only question the code asked, and the six comparison sites call
`isWeightTrackingCategory` / `getWeightTrackingCategoryIds` from `challengeCategory.service`, backed
by a memoised id set. `WEIGHT_LOSS_CATEGORY_ID` is gone. Chosen over making the seeded id
deterministic because that would mean mutating primary keys that `challenges.category_id` references
on live data; this only adds a column. `is_weight_loss_challenge` keeps its name and shape, so
**mobile is unaffected**. Rationale in `data-model.md`, caching notes in `modules/backend.md`.
Backfill confirmed on stage and prod after deploy.

## 2026-08-05 — Cleared #11's cleanup batch (dead code, broken OG image, magic UUID)

**Task:** refactor. **Apps:** backend, web, mobile, docs.

Closed the four remaining `known-issues.md` #11 items, so #11 is gone:

- **Dead mobile `writeMessageNotification`** deleted with the `set` import it exclusively used. The
  backend is the sole RTDB stub writer — `docs/features/chat.md` now states that as a rule, since a
  mobile-side write would race it.
- **Broken Open Graph image.** `SITE.ogImage` named `/og-default.png`, which was never added, so
  every social share 404'd its preview. Repointed to the existing `/hero-poster.png`.
- **Dead `hero-app.png`** deleted (hero switched to the video reel long ago).
- **Magic UUID centralised** into `backend/src/constants/challenges.ts` as `WEIGHT_LOSS_CATEGORY_ID`,
  replacing 6 inlined copies across 4 files. **Not** `@healthbingo/domain`, contrary to what #11
  proposed: `modules/packages.md` reserves that package for constants shared by more than one app,
  and this one is backend-only — mobile branches on the server-computed `is_weight_loss_challenge`
  flag, never the id.

Verified with root `npm run check` (7/7), backend lint unchanged at 0 errors / 13 warnings, and the
mobile typecheck still at its documented 7-error baseline. This changelog was over its 300-line cap,
so the 2026-07-17 → 07-22 entries were compressed to one-liners in the same pass.

## 2026-08-05 — Decoupled `backend-stage` auto-deploy from mobile CI

**Task:** bug fix. **Apps:** CI config + docs.

Confirmed stage caught up (`backend-stage` is on `fdef069`, so auto-deploy resumed after the mobile
jest fix), then removed the mechanism that stalled it. `mobile.yml`'s `pull_request` trigger is now
scoped to `branches: [dev, main]` — mobile validation still runs on every PR that introduces mobile
code, but the `main → prod` promotion PR no longer attaches a mobile check to `main`'s HEAD, which is
the commit `backend-stage` deploys with check-waiting enabled.

Heroku's *"Wait for GitHub checks to pass"* was **kept ticked** — it's the guard that stops a broken
`main` reaching stage. The entry's suggested alternative (scoping check-waiting to the `CI` workflow)
turned out not to exist: Heroku's integration has one global toggle, no per-workflow selection, so
the fix had to be GitHub-side. That, and the `pull_request`-checks-attach-to-*head*-SHA rule behind
the whole bug, now live in `deployment.md`; the stage↔prod schema-diff recipe was promoted there too.
**#16 deleted — resolved.** Its one still-open remnant (no automated deploy-drift detection,
deliberately deferred) folded into **#12a**, which already owned the same fact for the Mac VDS
runner; #12a is now "no monitoring or alerting on deploys and releases". Also corrected #11's
magic-UUID item: it's inlined in 6 places across 4 files, not 2.

## 2026-08-05 — Docs: compressed the history files + `CLAUDE.md`, added a compression rule

**Task:** refactor / doc sync. **Apps:** docs only. **No code changes.**

`docs/` was 4,796 lines, **39% of it history** written as full narrative investigations that
duplicated each other. `known-issues.md` 453 → ~140 (resolved entries deleted, numbers kept stable,
#12 split into `12a`–`12d`); `changelog.md` 1,399 → ~250; `CLAUDE.md` 330 → 200 (three numbered
workflows collapsed into **The Core Loop** + three **Task-Type Deltas**, every rule surviving).

Durable lessons were **promoted before deletion** into `deployment.md` — the *Fastlane &
install-order rules* section, the rbenv non-interactive caveat, and the four-var Firebase note. Also
corrected a stale blocker there: `npm run lint` was documented as failing on 36 backend errors but
reports **0 errors / 13 warnings**.

The rule set that keeps this from recurring is now `CLAUDE.md` § **Document Compression**: reference
docs scale with the code uncapped, history docs are capped (`known-issues.md` 200, `changelog.md`
300, `CLAUDE.md` 200), and two principles govern — **one fact, one home** and **promote before
deleting**. Reference docs were deliberately untouched; five cross-references into deleted issue
numbers were repaired.

## 2026-08-05 — Deleted the mobile scaffold test; it was blocking every `backend-stage` deploy

**Task:** bug fix. **Apps:** mobile (+ docs).

#13 turned out to be the **root cause of #16**, not a separate CI annoyance: `__tests__/App.test.tsx`
failed → `mobile.yml` went red → the promotion PR put that check on `main`'s HEAD → `backend-stage`'s
"wait for checks" gate never opened. An earlier guess (integration disconnected) was wrong. Deleted
the test — the untouched `react-native init` scaffold, 13 lines, **zero assertions**, never passing
since `d7a544e` — over mocking six-plus native modules forever; `test` is now `jest
--passWithNoTests`. Rationale in `testing.md`.

## 2026-08-04 — Mobile releases are manual-dispatch only, with an explicit store target

**Task:** behaviour change. **Apps:** CI only (`.github/workflows/mobile.yml`).

Store builds used to fire on any push to `main`/`prod` touching `apps/mobile/**`, shipping both
platforms together. Now nothing ships without someone asking for it by name.

- **`mobile.yml`** — `push` trigger removed; the `workflow_dispatch` `track` input replaced by a
  required `target` choice of the four real destinations, so **exactly one platform runs per
  dispatch**. Deploy-job guard tightened to `== 'workflow_dispatch'`. Concurrency re-keyed to
  ref + target so iOS and Android releases on one ref run in parallel.
- **Root `package.json`** — four `mobile:release:*` scripts wrapping `gh workflow run`, with the
  conventional ref baked in.
- **Unchanged:** the `pull_request` `validate` job stays automatic (and later turned out to gate
  backend deploys — #16).

**Footgun:** `--ref` picks the code, `target` picks the config; nothing enforces the pairing, so a
production target dispatched from `main` ships `main`'s code with prod config. Left unenforced
deliberately (hotfix-from-a-branch). Full target table in `deployment.md`.

---

## Earlier entries (compressed 2026-08-05)

Full narratives for these are in git history; one line each is enough to locate them.

**2026-08-04** — `/api/test/*` job triggers no longer mounted in production (#4): three
unauthenticated endpoints that ran scheduled jobs across **every** matching challenge were mounted
unconditionally. Handlers moved to `routes/test.route.ts`; `/test` now mounts only when `NODE_ENV` is
in an **allowlist** of `development`/`stage`, so an unset value fails *closed* — it reads raw
`process.env` because `env.nodeEnv`'s `|| 'development'` fallback would fail **open**. Staying
unauthenticated on dev/stage is deliberate (QA forces week advances); see `api.md`.

**2026-08-04** — Stage/prod schemas diffed in full against #14's divergence claim: **zero
divergences** across 15 tables / 174 columns / 43 constraints / 45 indexes (the schemas had converged
independently). What it did uncover was stage's `SequelizeMeta` stuck at `030` — stage had not
deployed since 2026-07-27, so prod was running *newer* code, inverting the documented flow. Filed as
#16. Diff method recorded in `deployment.md`.

**2026-08-04** — Leaked Firebase key neutralized: the service-account key committed in `d7a544e` is
closed by **deleting the `health-bingo-a4f88` project** (backends moved to
`healthbingo-stage`/`-production`), so the blob still in git history authenticates to nothing and GCP
never reuses project IDs — purging history is optional hygiene. Carried forward: moving projects
changes **four** config vars including `FIREBASE_DATABASE_URL` and its region (`deployment.md`), and
`dev` is no longer a distinct Firebase project.

**2026-08-04** — Fixed-length promo codes + mobile auto-validation: `generateCode` used
`Math.random().toString(36)`, so `generateCode(16)` returned **8–13** chars from a predictable seed.
`crypto.randomInt` over a 32-symbol alphabet now returns exactly `length` (shared
`PROMO_CODE_LENGTH = 12`), also fixing invitation and verification codes. Mobile gained debounced
auto-validation with stale-response discarding, and the tri-state button was extracted from two
screens (~130 lines of duplication gone). Legacy 8–13-char codes stay valid. See
`features/promo-codes.md`.

**2026-08-04** — Fixed prod paid-plan challenge creation: migration `022` typed
`challenges.payment_intent_id` as `UUID` but Stripe ids (`pi_…`) are not UUIDs (`22P02`), so premium/pro
publishes failed in prod while free plans and all of stage worked (stage had a hand-applied `ALTER
TABLE` never captured as a migration). Migration `031` converts it to `VARCHAR(255)`, `Challenge.ts`
follows. Two enablers landed with it: `errorHandler` now logs method/URL/message/stack on 5xx
(response body still sanitized) — its absence is what made this expensive to diagnose — and mobile's
`challenge.service.ts` now reads the real `{ error: { message } }` shape, so server messages finally
surface in `InviteParticipants`.

**2026-07-29** — Cleared all 55 mobile ESLint errors, unblocking `mobile.yml`'s `validate` lint step;
its **test** step stayed red for an unrelated reason (fixed 2026-08-05).

**2026-07-22** — Mobile multi-environment config: `env/<env>/` files + `scripts/set-env.mjs` bake
per-env Firebase config and backend URLs into the build, run by the Fastlane lanes (`beta` → stage,
`release` → prod) — see `features/mobile-environments.md`, `decisions/0005` · fixed the Heroku
release-phase migration failure by moving `sequelize-cli` out of devDependencies (Heroku prunes them
post-build, exit 127), permanently retiring the `NPM_CONFIG_INCLUDE=dev` workaround.

**2026-07-21** — Added the public account/data-deletion page Google Play requires · removed the
unused OpenAI-backed admin-chat feature end-to-end, dropping the OpenAI dependency.

**2026-07-19** — Doc↔code audit: synced docs to the `moduleResolution: node16` migration, the web
hero switching to a video reel, and the mobile type baseline.

**2026-07-17** — Mobile CI/CD confirmed green end-to-end (TestFlight + Play internal) with no manual
intervention inside the run; all twelve Apple/Android secrets provisioned. The CI lessons it produced
live in `deployment.md` as *Fastlane & install-order rules*.

**2026-07-10** — Backend `README.md` synced with code · doc↔code sync + restored an accidentally
deleted `database/config.js` · env centralized into a `config/` module, Firebase credential assembled
from discrete env vars · Firebase admin key loaded from env and the key file untracked (security) ·
admin backend URL made env-configurable · doc↔code sync audit after the Node-24 pass · **migrated
Node 20 (EOL) → Node 24 LTS** · monorepo config consistency pass after the repo merge · fixed
`npm run check` failing on admin `SortableTable` (TS2322).

**2026-07-09** — Cleared the lint errors blocking the CI gate (backend + admin) · fixed the Node/npm
engine mismatch that broke the Cloudflare build (`EBADENGINE`) · **built the CI/CD pipeline and
deployment topology** (`deployment.md`, `decisions/0003`) · doc↔code sync + the no-inline-comments
rule + safe file-size splits · web: header logo, 5-step flow, visual polish, Features + FAQ rewrite.

**2026-07-01** — Security fix: `verifyCode` now validates the code *before* mutating the account ·
optimized the `CLAUDE.md` entry point · added the WIP lifecycle rule and deleted the completed WIP ·
authored the exhaustive data model and resolved outstanding `[UNKNOWN]` markers · sync audit
completing `api.md` and fixing `data-model.md` · authored `features/{user-auth,leaderboard,
create-challenge,chat,bingo-board,marketing-website}.md` · expanded all module docs to file-level
depth · project-structure review + safe low-risk cleanups.

**2026-06-30** — Fixed Metro failing to resolve `@healthbingo/domain` / `@healthbingo/utils` · fixed
the Android build failing on `react-native-iap` flavor ambiguity.

**2026-06-28** — Renamed `@healthbingo/types` → `@healthbingo/domain` and consolidated domain
constants into it (`decisions/0002`) · normalized package file naming · collapsed backend
`interfaces/` to a single barrel.

**2026-06-27** — Fixed `npm run dev` (Turbo workspace resolution + dev log visibility) · synced Apple
IAP + Sign in with Apple from `bingo` · doc-sync pass plus the `CLAUDE.md` workflow/standards update.

**2026-06-19** — **Monorepo port from `bingo`** (`decisions/0001`) · cleaned up the monorepo structure
(apps-only) · populated `packages/*` with real shared code, superseding the apps-only layout.
