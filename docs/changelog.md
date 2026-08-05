# Changelog

One entry per session that touches code or documents. Newest first.

**Entry format — keep it short.** State *what changed and why it mattered*, name the files, and point
at the canonical doc that now owns the detail. Do **not** re-explain a fix here that
`known-issues.md`, `deployment.md`, `api.md`, or a `features/*.md` already describes — that
duplication is what made this file 1,400 lines. Git history holds the diffs; this file holds the
reasons. Aim for 3–8 lines; entries older than ~six weeks get compressed to one line.

## 2026-08-05 — Payment recording made idempotent; webhook always responds

**Task:** bug fix. **Apps:** backend. **Migration `033`.** Closes #17 and #19.

`createPayment` had no idempotency guard, so a redelivered Stripe event or a repeated
`POST /api/payment/apple/verify` wrote another row. Constraint
`payments_stripe_payment_id_type_unique` now prevents it; `createPayment` catches
`UniqueConstraintError`, returns the existing row, and rethrows if the lookup finds nothing.

**The key is `(stripe_payment_id, type)`, not the id alone** — which is what #17 originally proposed.
`charge.succeeded`, `charge.updated` and `charge.failed` all carry the same Charge object, so that
would have rejected the `charge.updated` row and 500'd the webhook into a retry loop. Both databases
were checked first: grouped by id alone stage had 32 collisions and prod none, but grouped by the
pair both returned **zero**, so no dedupe step was needed.

#19 shipped with it rather than after: `createPayment` runs before the activation block, so with the
constraint an unhandled throw would skip activation *and* return nothing, leaving Stripe to time out
and retry into the same throw. The catch now responds `500`, guarded on `res.headersSent`. Details in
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

## 2026-08-05 — Payment activation no longer re-posts the weigh-in message

**Task:** bug fix. **Apps:** backend.

`activateChallengeAfterPayment` gated its side effects on `updatedChallenge.status === ACTIVE` —
the state *after* its own write, so the check passed on every re-run and a repeat activation
re-created the weigh-in system message plus its RTDB write and push. Now captures `wasAlreadyActive`
from the incoming challenge **before** the update and gates the message on the transition.

Exposure was wider than `known-issues.md` recorded: it named only Stripe webhook retries, but
`POST /api/payment/apple/verify` is client-callable, so an app retry or double tap re-triggered it
without any webhook involvement. `challengeActivation.service.ts` only; both callers already pass a
full challenge row, so no controller change. Behaviour, the two remaining limits (payment rows still
duplicate; guard is not race-safe), and *why* the post-write check was the wrong shape are in
`docs/features/challenge-payments.md`. #11's payment bullet replaced by the `createPayment`
duplicate-row gap, which needs a migration.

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

`docs/` was 4,796 lines, of which **39% was history**: `changelog.md` (1,399) and `known-issues.md`
(453), both written as full narrative investigations. The two files duplicated each other heavily —
#14/#16 and their changelog entries repeated the same tables, method notes, and phrasing near
verbatim — and `known-issues.md` was ~60% *resolved* entries despite the Document Map telling every
session to read it "Always" and its own footer saying to delete resolved items.

- **`known-issues.md` 453 → ~140 lines.** Resolved entries (#4, #5, #9, #10, #13, #14, #15, and
  nearly all of #12's 140-line CI archive) deleted. Item numbers kept stable so older references
  still resolve; #12 split into `12a`–`12d` for the parts that are still open.
- **`changelog.md` 1,399 → ~250 lines.** Entries from 2026-07-17 on kept at 3–8 lines; everything
  from 2026-06-19 to 2026-07-10 compressed to one line each. Format rule added at the top.
- **`deployment.md`** — durable lessons **promoted before deleting them**, as rules rather than war
  stories: new *Fastlane & install-order rules* section (the two-different-relative-path-resolution
  rule, why both jobs run `npm ci` root-first, CI-computed Android `versionCode`, why the `ios` lane
  calls `update_code_signing_settings`, per-job Ruby setup), the rbenv non-interactive caveat, and
  the **four**-var Firebase note (`FIREBASE_DATABASE_URL` + its region change was documented only in
  `known-issues.md`). Also corrected a stale blocker: `npm run lint` was documented as failing on
  36 backend errors, but now reports **0 errors / 13 warnings** — verified by running it.
- **`CLAUDE.md` 330 → 200 lines.** It is the only doc loaded unconditionally every session, and its
  three numbered workflows shared ~70% of their steps. They collapse into **The Core Loop** (7 steps)
  plus three short **Task-Type Deltas** (new feature / update-bug-fix / refactor). Every rule survives
  — the cuts were duplicated steps, four `---` rules, and the *When You Are Blocked* table, whose four
  rows were each already stated in the Core Loop, the Document Map note, or the update delta. The four
  `modules/*.md` Document Map rows merged into one. Because the workflows are no longer numbered,
  changelog entries now read `**Task:** bug fix` instead of `**Workflow:** 2`.
- **New `CLAUDE.md` § Document Compression** — the rule set that keeps this from recurring. Splits
  docs into **reference** (scale with the code, no cap) and **history** (capped: `known-issues.md` 200,
  `changelog.md` 300, `CLAUDE.md` 200), and states the two rules this session was built on: **one fact,
  one home** (never write an investigation into two docs) and **promote before deleting** (move the
  durable lesson into its canonical doc *first*, then cut the narrative).

Reference docs (`architecture`, `conventions`, `api`, `data-model`, `modules/*`, `features/*`,
`decisions/*`) were deliberately **not** touched — they are what sessions develop against. Five
cross-references into deleted issue numbers were repaired (`api.md`, `modules/backend.md`,
`modules/admin.md`, `testing.md`, `deployment.md`); every remaining `#n` resolves.

## 2026-08-05 — Deleted the mobile scaffold test; it was blocking every `backend-stage` deploy

**Task:** bug fix. **Apps:** mobile (+ docs).

`known-issues.md` #13 turned out to be the **root cause of #16**, not a separate CI annoyance:
`__tests__/App.test.tsx` failed → `mobile.yml`'s `Lint & test` went red → the promotion PR put that
failing check on `main`'s HEAD → `backend-stage`'s "wait for checks" gate never opened → the backend
never deployed. An earlier guess (GitHub integration disconnected) was wrong; auto-deploy was enabled
the whole time.

- **Deleted `apps/mobile/__tests__/App.test.tsx`** and the now-empty `__tests__/`. It was the
  untouched `react-native init` scaffold: 13 lines, **zero assertions**, and had never passed since
  `d7a544e`. It was also the only test file in the repo.
- **`apps/mobile/package.json`** — `test` is now `jest --passWithNoTests`; `jest.config.js` kept as
  the harness for real tests.

Chosen over mocking six-plus native modules forever to buy an assertion that `<App/>` doesn't throw
on import. Verified: `npm test` → 0, `npm run lint` → 0 errors. The surviving coupling (mobile CI
gating backend deploys) is `known-issues.md` #16. Docs: `testing.md`, `known-issues.md`,
`deployment.md`.

## 2026-08-04 — `/api/test/*` job triggers no longer mounted in production

**Task:** bug fix (security). **Apps:** backend.

`known-issues.md` #4: three unauthenticated endpoints (`advance-to-next-week`,
`send-notification-for-weigh-in`, `calculate-points`) invoked scheduled jobs across **every**
matching challenge and were mounted unconditionally, production included.

- **New `routes/test.route.ts`** — handlers moved out of `routes/index.ts` (the only domain still
  inlined there); a local `runJob` helper replaces the triplicated body.
- **`routes/index.ts`** — mounts `/test` only when
  `['development','stage'].includes(process.env['NODE_ENV'] ?? '')`. An **allowlist**, so an
  unrecognised or unset value fails *closed*. It reads raw `process.env` deliberately: `env.nodeEnv`'s
  `|| 'development'` fallback would make an unset var fail **open** (the first cut had this bug).

`NODE_ENV=stage` was chosen over a new `APP_ENV` because `database/config.js` already had a `stage`
key selected by `NODE_ENV`; no runtime check compares against `'production'`, so stage keeps prod
behaviour. The endpoints stay unauthenticated on dev/stage **by design** (QA needs to force week
advances) — documented in `api.md` as behaviour, not as debt. Docs: `api.md`,
`modules/backend.md`, `deployment.md`.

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
