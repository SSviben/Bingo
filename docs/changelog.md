# Changelog

One entry per session that touches code or documents. Newest first.

**Entry format — keep it short.** State *what changed and why it mattered*, name the files, and point
at the canonical doc that now owns the detail. Do **not** re-explain a fix here that
`known-issues.md`, `deployment.md`, `api.md`, or a `features/*.md` already describes — that
duplication is what made this file 1,400 lines. Git history holds the diffs; this file holds the
reasons. Aim for 3–8 lines; entries older than ~six weeks get compressed to one line.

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

## 2026-08-04 — Stage/prod schemas diffed: zero drift, but stage was 8 days behind on deploys

**Task:** refactor (audit). **Apps:** docs only. All DB access read-only.

`known-issues.md` #14 claimed stage and prod had diverged. Both databases were dumped and diffed in
full — **zero divergences** across 15 tables / 174 columns / 43 constraints / 45 indexes.
`challenges.payment_intent_id` was `varchar(255)` on both; the schemas had converged independently
(stage's hand patch, prod's migration `031`). #14's "assume there are others" warning was
empirically false.

What the diff actually uncovered: stage's `SequelizeMeta` stopped at `030` because **stage had not
deployed code since 2026-07-27** — production was running *newer* code than stage, inverting the
documented flow and invalidating "it works on stage" for every change. Filed as #16 (root-caused the
next day). The repeatable diff method is recorded in `docs/deployment.md` (Heroku section).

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

## 2026-08-04 — Leaked Firebase key neutralized: `health-bingo-a4f88` project deleted

**Task:** refactor (doc sync). **Apps:** docs + `apps/mobile/env/README.md`. **No source changes.**

The Firebase admin service-account key committed in `d7a544e` is **closed** — not by rotation but by
deleting the entire `health-bingo-a4f88` GCP project and moving both backends to
`healthbingo-stage` / `healthbingo-production`. The blob is still in git history but authenticates to
nothing, and GCP never reuses project IDs. Purging history is optional hygiene now.

`npm run env:dev` re-synced the committed mobile build config, which still pointed at the deleted
project (release builds were never affected — Fastlane runs `set-env.mjs` per lane — but a fresh
clone would have built against a dead project). Two facts carried forward: moving projects changes
**four** config vars including `FIREBASE_DATABASE_URL` and its region (see `deployment.md`), and
`dev` is no longer a distinct Firebase project — it points at `healthbingo-stage`.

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

## 2026-08-04 — Fixed-length promo codes + mobile auto-validation

**Task:** bug fix + behaviour change. **Apps:** backend, mobile, `packages/domain`.

`generateCode` used `Math.random().toString(36).substring(...)`, so `generateCode(16)` actually
returned **8–13** characters (10–11 in 97% of 200k samples) and was seeded from a predictable source.

- **`packages/domain/src/promo.ts`** — new `PROMO_CODE_LENGTH = 12`, shared by backend minting and
  the mobile length gate.
- **`backend/utils/random.ts`** — loops `crypto.randomInt` over a 32-symbol alphabet, returning
  **exactly** `length` chars (60 bits at 12). Also fixed invitation (8) and verification (6) codes,
  which shared the helper.
- **`mobile/hooks/usePromoCode.ts`** + **`components/common/PromoCodeField.tsx`** (both new) — debounced
  auto-validation at full length, stale-response discarding via a request-id ref, and the tri-state
  button extracted from the two screens that duplicated it verbatim (~130 lines of duplication gone;
  `PayChallenge` 472 → ~390).

Two latent bugs fell out: `PayChallenge`'s spinner could never appear, and a validated code kept its
green check and `$0.00` after the user edited the field. Legacy 8–13-char codes stay valid (lookup is
exact-match, unconstrained). See `features/promo-codes.md`.

## 2026-08-04 — Fix prod paid-plan challenge creation (`payment_intent_id` typed UUID)

**Task:** bug fix. **Apps:** backend, mobile.

Publishing a **premium**/**pro** challenge failed in production; free plans worked, and every plan
worked on stage. Migration `022` declared `challenges.payment_intent_id` as `Sequelize.UUID`, but the
value written is a Stripe id (`pi_3U0Oms…`) → `22P02 invalid input syntax for type uuid`. Free plans
omit the field, hence the split. Stage was unaffected because a hand-applied `ALTER TABLE` had
already made it `varchar` — never captured as a migration (that was #14).

- **`migrations/031-fix-payment-intent-id-type.js`** — `TYPE VARCHAR(255) USING …::text`; lossless,
  no-op on stage.
- **`models/Challenge.ts`** — `UUID` → `STRING`, matching the always-`STRING` `payments` columns.
- **`middleware/errorHandler.ts`** — 5xx now logs method, URL, message, stack; the response body
  stays sanitized. Previously a 500 produced only a morgan line, which is what made this expensive.
- **Mobile** — `challenge.service.ts` read `body.message` but the shape is `{ error: { message } }`,
  so server messages never surfaced; `InviteParticipants.tsx` now shows them.

## 2026-07-29 — Clear all 55 mobile ESLint errors

**Task:** bug fix. **Apps:** mobile. Unblocked `mobile.yml`'s `validate` lint step; the
**test** step stayed red for an unrelated reason (#13, fixed 2026-08-05).

## 2026-07-22 — Mobile multi-environment config (dev / stage / prod)

**Task:** new feature. **Apps:** mobile. `env/<env>/` files + `scripts/set-env.mjs` bake per-env
Firebase config and backend URLs into the build; Fastlane lanes run it (`beta` → stage,
`release` → prod). See `features/mobile-environments.md` and
`decisions/0005-mobile-env-config.md`.

## 2026-07-22 — Fix Heroku release-phase migration failure (`sequelize-cli: not found`)

**Task:** bug fix. **Apps:** backend. The root `Procfile` `release:` phase runs
`sequelize-cli`, which was a **devDependency** and so pruned by Heroku after build (exit 127). Moved
into `dependencies`, permanently removing the `NPM_CONFIG_INCLUDE=dev` workaround. See
`deployment.md`.

## 2026-07-21 — Add public account/data-deletion page (Google Play Data safety fix)

**Task:** new feature. **Apps:** web. Google Play requires a publicly reachable account/data
deletion URL. See `features/marketing-website.md`.

## 2026-07-21 — Remove the admin-chat feature (toolbox / OpenAI) end-to-end

**Task:** refactor. **Apps:** backend, admin. Deleted the unused OpenAI-backed admin chat
across routes, controller, service, and UI, dropping the OpenAI dependency.

## 2026-07-19 — Docs: full code↔doc audit (node16, web hero, mobile types)

**Task:** refactor (doc sync). **Apps:** docs. Synced docs to the `moduleResolution: node16` migration, the web
hero switching to a video reel, and the mobile type baseline.

## 2026-07-17 — Mobile CI/CD confirmed green end-to-end (TestFlight + Play internal)

**Task:** refactor (verification + doc sync). The full Fastlane pipeline built, signed, and submitted
both apps with no manual intervention inside the run. All Apple and Android credentials provisioned
(twelve secrets — table in `deployment.md`). Getting here produced the CI lessons now recorded as
*Fastlane & install-order rules* in `deployment.md`: the fastlane relative-path split, the root-first
`npm ci` requirement, CI-computed Android `versionCode`, `update_code_signing_settings` before
`build_app`, the `runs-on` label mismatch, and `ruby/setup-ruby@v1` being unusable on the Mac VDS.

---

## Earlier entries (compressed 2026-08-05)

Full narratives for these are in git history; one line each is enough to locate them.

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
