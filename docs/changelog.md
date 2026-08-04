# Changelog

One entry per session that touches code or documents. Newest first.

## 2026-08-05 — Deleted the mobile scaffold test; it was blocking every `backend-stage` deploy

**Workflow:** 2 (bug fix). **Apps:** mobile (+ docs).

`known-issues.md` #13 — `Mobile / validate` red on the jest scaffold test — turned out to be the
**root cause of #16** (stage not auto-deploying), not a separate CI-hygiene annoyance.

**The chain:** `__tests__/App.test.tsx` fails → the `Lint & test` job in `mobile.yml` fails on every PR
→ the merge commit on `main` inherits a failing check run → `backend-stage`'s *"Wait for GitHub checks
to pass before deploy"* never sees green → the backend never deploys. Confirmed against
`origin/main` HEAD `0d90948`: combined status `pending`, with `failure — Lint & test` among its check
runs. An earlier guess in #16 (GitHub integration disconnected / auto-deploy off) was **wrong** —
the Heroku Deploy tab shows automatic deploys from `main` enabled the whole time.

- **Deleted `apps/mobile/__tests__/App.test.tsx`** (and the now-empty `__tests__/`). It was the
  untouched `npx react-native init` scaffold: 13 lines, **zero assertions**, rendering `<App/>` and
  asserting nothing. It had **never passed** since `d7a544e`.
- **`apps/mobile/package.json`** — `test` is now `jest --passWithNoTests`. `jest.config.js` is kept as
  the harness, so the script needs no further change when real tests arrive.

**Why delete rather than mock.** #13 offered both routes. Mocking would mean maintaining stubs for
six-plus native modules (`@stripe/stripe-react-native`, Firebase, Google/Apple sign-in,
`react-native-iap`, `react-native-sound`, …) forever, to buy an assertion that `<App/>` does not throw
on import — a signal that degrades as mocks drift from the real modules. It was also **the only test
file in the repo**: backend (payments, auth, point calculation), admin, web, and `packages/*` have
none. A whole-`App` smoke test is hard to justify as essential while `payment.controller.ts` has zero
coverage.

Verified: `npm test` → exit 0, `npm run lint` → 0 errors (112 pre-existing warnings), so
`Mobile / validate` passes.

**How a mobile check reached `main`'s HEAD at all** — worth stating, because mobile *deploys* are
manual-dispatch and are not the gate. `mobile.yml`'s `validate` job still runs on `pull_request`
(only the deploy jobs became `workflow_dispatch` in `9435c81`), and a `pull_request` attaches its check
runs to the **PR head SHA**. The promotion PR is `head=main → base=prod` (PR #8), so its checks land on
`main`'s HEAD — the exact commit `backend-stage` deploys. A normal `dev → main` PR has `head=dev` and
never touches main; with no `push` trigger left on `mobile.yml`, the promotion PR is the *only* path by
which a mobile check reaches `main`'s HEAD, and only when it carries `apps/mobile/**` changes (PR #8
did, via `ee2afc5`).

**Still open, deliberately not fixed here:** that coupling. Whenever a `main → prod` promotion includes
mobile changes, a mobile `validate` failure blocks `backend-stage`. Native builds are *not* involved.
Recorded in #16 as a decision to make, not a bug to patch blindly — along with the observation that a
blocked deploy leaves **no failed release** in Heroku's activity feed, which is why this went unnoticed
for eight days.

Docs synced: `docs/testing.md` (current state rewritten — the repo now has zero test files; backend
service layer named as where coverage should start), `docs/known-issues.md` (#13 resolved with the
rationale; #16 root cause corrected), `docs/deployment.md` (the auto-deploy warning now names the
check-gating mechanism rather than the wrong disconnected-integration guess).

## 2026-08-04 — Stage/prod schemas diffed: zero drift, but stage is 8 days behind on deploys

**Workflow:** 3 (audit + doc sync). **Apps:** docs only. **No code changes.** All DB access read-only.

`known-issues.md` #14 claimed stage and prod schemas had diverged and warned that nobody had checked
how far. Both databases were dumped and diffed in full — **there are no divergences.**

| Compared | Count | Differences |
|---|---|---|
| Tables | 15 | — |
| Columns (type, length, nullability, default) | 174 | **0** |
| Constraints (PK / FK / unique / check) | 43 | **0** |
| Indexes | 45 | **0** |

`challenges.payment_intent_id` — the original symptom — is `character varying(255)` on both. The
schemas converged independently: stage's un-migrated hand patch had already made it `varchar`, and
migration `031` (#15's fix) moved prod off `uuid`. Same destination, different routes. #14's
"assume there are others" warning was empirically false.

**What the diff actually uncovered (new #16).** The single remaining difference was migration state:
stage's `SequelizeMeta` stops at `030`, missing `031`. That is not drift — **stage has not deployed
code since 2026-07-27** (v152, `a51571d`), while prod deployed `8909667b` on 2026-08-04. Three commits
sit on `origin/main` undeployed to stage, including `031` itself. Every stage release after v152 is a
config-var change. So **production is running newer code than stage**, inverting the documented
dev → stage → production flow — a strictly worse version of what #14 was worried about, since stage
now invalidates "it works on stage" for *any* change, not just schema-related ones. No failed releases
appear in the history (no deploy attempts at all), pointing at the GitHub integration being
disconnected rather than builds failing. Ops fix, not a code fix.

**Method note, recorded in #14** for repeatability: local `psql` is not installed so `heroku pg:psql`
is unavailable. Pull `DATABASE_URL` per app and query `information_schema.columns`,
`table_constraints` + `key_column_usage`, and `pg_indexes` through the `pg` driver, emitting sorted
per-object lines for a plain text diff.

Docs synced: `docs/known-issues.md` (#14 rewritten as resolved with the diff evidence; new #16 for the
deploy gap), `docs/deployment.md` (stage auto-deploy flagged as currently not functioning).

## 2026-08-04 — `/api/test/*` job triggers no longer mounted in production

**Workflow:** 2 (bug fix — security). **Apps:** backend.

`known-issues.md` #4: three unauthenticated endpoints invoking scheduled jobs — `advance-to-next-week`,
`send-notification-for-weigh-in`, `calculate-points` — were mounted unconditionally, production
included. Each runs across **every** matching challenge, so an anonymous `curl` could advance every
challenge's week, rewrite the leaderboard, or push a notification to every participant.

- **New `routes/test.route.ts`** — the three handlers moved out of `routes/index.ts`, which had them
  inlined while every other domain already had its own `*.route.ts`. A local `runJob` helper replaces
  the triplicated `await job(); res.status(200).json({ status:'OK', timestamp })` body. Behaviour is
  unchanged, including the absence of try/catch (see below).
- **`routes/index.ts`** — mounts `/test` only when the module-local
  `testRoutesEnabled = ['development','stage'].includes(process.env['NODE_ENV'] ?? '')`. Three job
  imports dropped. It reads `process.env` rather than `env.nodeEnv` because that field's
  `|| 'development'` fallback makes an unset `NODE_ENV` fail **open**; `?? ''` maps unset and empty to
  the same out-of-allowlist value. `env.nodeEnv` keeps its fallback, so Postgres SSL and error-handler
  behaviour are untouched. The bare `import '../config'` is a side-effect import guaranteeing
  `dotenv.config()` runs before the flag is evaluated — proven redundant today (the transitive chain
  through `auth.routes` already loads config) but kept so the ordering dependency is visible rather
  than accidental; if it broke, local dev would silently stop mounting the routes.
- **`config/env.ts` and `index.ts`** — unchanged. Both briefly carried this feature and were reverted:
  a `testRoutesEnabled` field in `env.ts` (single consumer — the flag belongs at its use site), and a
  boot log line in `index.ts` announcing the mount state (the existing `Server running on port … in
  <nodeEnv> mode` line already prints the gate's only input, so it restated a derivable fact).
  `git diff` on both is now empty.

**Why `NODE_ENV` and not a new `APP_ENV`.** A dedicated var was proposed first and rejected: the repo
*already* had a `stage` key in `src/database/config.js` (same SSL options as `production`), which
`sequelize-cli` selects by `NODE_ENV` — so `NODE_ENV=stage` was half-built, and adding `APP_ENV` would
have created a second environment vocabulary beside it. Verified that no runtime check compares against
`'production'`: `database/index.ts:4` and `errorHandler.ts:45` both test `=== 'development'`, so stage
keeps prod's behaviour (Postgres SSL on, stacks sanitised). Ops: `NODE_ENV=stage` on `backend-stage`,
`NODE_ENV=production` on `backend-prod` (both set).

**Allowlist, not denylist** — `includes(...)` rather than `!== 'production'`, so an unrecognised value
fails closed. Verified against the compiled config: `development`/`stage` → mounted; `production`,
`staging`, `PRODUCTION`, `''`, and **unset** → not mounted.

The first cut of this gate read `env.nodeEnv` and so failed **open** on an unset `NODE_ENV` (that
field's `|| 'development'` fallback). Caught during verification and fixed by moving the flag into
`config/env.ts` and evaluating it against the raw variable — which also removed the last advantage the
rejected `APP_ENV` design had, leaving no residual.

**By design, not a gap:** the endpoints stay unauthenticated on dev/stage — deliberate, so QA can force
a week advance instead of waiting seven days. A shared-secret header was offered and declined for this
pass. Recorded in `docs/api.md` as behaviour, not in `known-issues.md` as debt.

**Not changed (pre-existing, out of scope):** the handlers have no try/catch, and Express 4 does not
catch async rejections — a throwing job leaves the request hanging rather than returning 500. Carried
over verbatim from the original code.

`npx tsc --noEmit` clean. Docs synced: `docs/api.md`, `docs/modules/backend.md` (jobs table + Routes
section), `docs/deployment.md` (config-var step now specifies `NODE_ENV` per app, with the devDep-pruning
side effect), `docs/known-issues.md` (#4 rewritten).

## 2026-08-04 — Leaked Firebase key neutralized: `health-bingo-a4f88` project deleted

**Workflow:** 3 (doc sync). **Apps:** docs + `apps/mobile/env/README.md`. **No source changes.**

`docs/known-issues.md` #6 — the Firebase admin service-account private key committed in `d7a544e` and
still recoverable from git history — is **closed**. The fix was not a key rotation: the entire
**`health-bingo-a4f88` GCP/Firebase project was deleted**, and both backends moved to new projects
(`healthbingo-stage` / `healthbingo-production`). The leaked blob is still reachable via
`git show d7a544e:...`, but it now authenticates to nothing — the service account, its project, and
every resource behind it are gone. GCP never reuses project IDs, so the old ID cannot be re-claimed.
Purging the blob from history is optional hygiene now, not a security action.

`npm run env:dev` was run to re-sync the mobile active build config, which was still committed
pointing at the deleted project (`android/app/google-services.json`, `ios/GoogleService-Info.plist`,
`src/config/env.generated.ts` — now on `healthbingo-stage`). Release builds were never affected
(Fastlane runs `set-env.mjs` per lane), but a fresh clone would have built against a dead project.

**Two things worth carrying forward:**
- **Moving projects changes four backend config vars, not one.** `config/env.ts` assembles the
  credential from `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` — plus
  `FIREBASE_DATABASE_URL` alongside it. The RTDB **region** also changed (old
  `asia-southeast1.firebasedatabase.app` → default `firebaseio.com`). Rotating only the private key
  leaves `firebase-admin` unable to initialize, killing chat + push silently.
- **`dev` is no longer a distinct Firebase project.** It now points at `healthbingo-stage`, the same
  project as `stage`; it survives only as the *committed default* for a fresh clone.

Docs synced: `docs/known-issues.md` (#6 rewritten as resolved, with the four-var deploy note),
`docs/firebase-setup.md` (committed-default project corrected; the "Relationship to the leaked key"
section closed; the stage/prod `REPLACE_ME_*` prerequisite marked done),
`docs/features/mobile-environments.md` (dev row + the placeholder paragraph),
`apps/mobile/env/README.md` (per-env project table replaces the "⚠️ placeholders" section; also fixed
a stale path — it claimed `src/constants/env.generated.ts`, but `set-env.mjs:38` writes
`src/config/env.generated.ts`), `docs/decisions/0005-mobile-env-config.md` (dated amendment — Context
left intact as an accurate record of its date).

**Still open, unrelated to this:** `docs/known-issues.md` #4 (unauthenticated `POST /api/test/*`
endpoints, mounted unconditionally in production) is now the highest-severity open item.

## 2026-08-04 — Mobile releases are manual-dispatch only, with an explicit store target

**Workflow:** 2 (behaviour change). **Apps:** CI only (`.github/workflows/mobile.yml`).

Mobile store builds fired automatically on any push to `main`/`prod` touching `apps/mobile/**`, and
both platforms went out together. Now nothing ships without someone asking for it, by name.

- **`.github/workflows/mobile.yml`** — removed the `push` trigger entirely. Replaced the
  `workflow_dispatch` `track` input (`beta`/`release`, which fanned out to both platforms) with a
  required `target` choice of the four real destinations:

  | `target` | Job | Lane | Env | Lands in |
  |---|---|---|---|---|
  | `ios-testflight` | `ios` | `ios beta` | stage | TestFlight |
  | `android-internal` | `android` | `android beta` | stage | Play internal testing |
  | `ios-appstore` | `ios` | `ios release` | prod | App Store |
  | `android-production` | `android` | `android release` | prod | Play production |

  Each deploy job's `if` now names its own targets, so **exactly one platform runs per dispatch**
  (previously a dispatch always ran both). The guard also tightened from
  `github.event_name != 'pull_request'` to `== 'workflow_dispatch'` — same protection for the
  self-hosted Mac runner, stated positively now that push is gone.
- **Concurrency group** re-keyed from `${{ github.workflow }}-${{ github.ref }}` to
  `${{ github.ref }}-${{ inputs.target || 'pr' }}`, so an iOS and an Android release on the same ref
  run in parallel rather than serialising; a repeat of the *same* target still queues.
- **Root `package.json`** — four release scripts so a dispatch is one command from the repo root,
  with the conventional ref baked in: `mobile:release:testflight` and `mobile:release:play-internal`
  (`--ref main`), `mobile:release:appstore` and `mobile:release:play-production` (`--ref prod`).
  Each is a thin `gh workflow run mobile.yml --ref <branch> -f target=<target>` wrapper — they add
  no logic, so releasing a non-conventional ref still means calling `gh` directly. Requires the
  GitHub CLI, authenticated with `workflow` scope.
- **Unchanged:** the `pull_request` `validate` job (lint + jest, `ubuntu-latest`) stays automatic —
  it is the only mobile job that still self-triggers, and it never uploads anything. Fastlane lanes,
  the Fastfile, and all twelve mobile secrets are untouched.

**Footgun worth knowing:** `--ref` picks the code, `target` picks the config — they are independent
and nothing enforces the pairing. The lane alone drives `set-env.mjs`, so `ios-appstore` dispatched
from `main` would ship `main`'s code with **prod** config. Run production targets with `--ref prod`.
Left unenforced deliberately (hotfix-from-a-branch is a legitimate need); documented in
`docs/deployment.md` and `docs/features/mobile-environments.md`.

Docs synced: `docs/deployment.md` (new *Mobile releases* section with the target table and `gh`
commands), `docs/architecture.md`, `docs/features/mobile-environments.md`, `docs/known-issues.md`
(#12 no longer claims a fully automatic run), `docs/decisions/0003-cicd-and-deployment.md`
(dated amendment — the branch→store mapping it recorded is superseded),
`docs/decisions/0004-self-hosted-macos-runner.md` (runner gating), `README.md`.

## 2026-08-04 — Fixed-length promo codes + mobile auto-validation

**Workflow:** 2 (bug fix + behaviour change). **Apps:** backend, mobile, `packages/domain`.

Promo codes were **variable length**, not the 16 characters the call site asked for.
`generateCode` built codes from `Math.random().toString(36).substring(2, 2 + length)`; that base-36
expansion is only ~11–13 characters and drops trailing zeros, so `generateCode(16)` returned **8–13**
characters — 10 or 11 in 97% of 200k sampled runs. It was also seeded from `Math.random()`, which is
predictable from prior outputs.

- **`packages/domain/src/promo.ts`** — new `PROMO_CODE_LENGTH = 12`, the shared source of truth for
  backend minting and the mobile length gate.
- **`backend/utils/random.ts`** — `generateCode` now loops `crypto.randomInt` over a 32-symbol
  alphabet (`2-9`, `A-Z` minus `I`/`O`) and returns **exactly** `length` characters. Verified: 200k
  samples, one distinct length. 12 chars × 32 symbols = 60 bits. This also fixed invitation codes
  (8) and email verification codes (6), which shared the same helper. `shuffleArray` is untouched.
- **`backend/controllers/promo.controller.ts`** — `generateCode(16)` → `generateCode(PROMO_CODE_LENGTH)`.
- **`mobile/hooks/usePromoCode.ts` (new)** — owns promo-input state for both redemption screens.
  Auto-fires validation (400 ms debounce) once the input reaches `PROMO_CODE_LENGTH`; uppercases
  input; clears the valid verdict on **any** edit; discards stale in-flight responses via a
  request-id ref so a late response cannot re-light the check on a code the user has since changed.
- **`mobile/components/common/PromoCodeField.tsx` (new)** — the promo input + tri-state button
  (idle `check` / spinner while validating / filled `check-circle` when valid), extracted from the
  two screens that duplicated it verbatim. Adds `autoCapitalize="characters"`, `autoCorrect={false}`,
  `maxLength` — the backend lookup is case-sensitive, so edge normalisation is what makes
  auto-validation fire reliably.
- **`mobile/screens/create-challenge/PayChallenge.tsx`**, **`mobile/components/play-challenge/PaymentModal.tsx`** —
  both now consume the hook + field. Removed ~60 lines of duplicated JSX and ~70 of duplicated
  styles; `PayChallenge` drops from 472 to ~390 lines.

Two latent bugs fell out of this: `PayChallenge.handleValidatePromo` never set
`isValidatingPromo = true`, so its spinner could never appear; and in both screens a validated code
kept its green check and `$0.00` price after the user edited the field, so "Apply Promo & Pay" fired
with a code the UI had already misrepresented (the server rejected it, but only after the attempt).

Legacy codes (8–13 chars, base-36) remain valid — lookup is exact-match with no length constraint.
Only auto-validation is length-gated, so those are redeemed via the validate button. Not addressed:
`decrementPromoUsage` is a non-atomic read-then-write, and a `promos.code` unique-index collision
would surface as a 500 with no retry (negligible at 60 bits). Both are recorded in the new feature doc.

**Docs:** new `docs/features/promo-codes.md` (file-level depth for the generator, hook, and field);
updated `modules/backend.md`, `modules/mobile.md`, `modules/packages.md`, `api.md`, `data-model.md`,
`features/challenge-payments.md`, and the `CLAUDE.md` Document Map is unchanged (the `docs/features/*`
glob already covers the new file).

**Verification:** `@healthbingo/domain` build clean; backend `tsc --noEmit` clean; mobile
`tsc --noEmit` reports the same **7 pre-existing** baseline errors and no new ones; eslint clean on
all new/changed mobile files.

## 2026-08-04 — Fix prod paid-plan challenge creation (`payment_intent_id` typed UUID)

**Workflow:** 2 (bug fix). **Apps:** backend, mobile.

Publishing a **premium** or **pro** challenge from the production Android app failed with
"Failed to publish challenge". Free plans worked, and every plan worked against stage.

**Root cause.** Migration `022` declared `challenges.payment_intent_id` as `Sequelize.UUID`. The
value written at `challenge.controller.ts:278` is a Stripe payment intent id (`pi_3U0Oms…`), not a
UUID, so Postgres rejected the insert with `22P02 invalid input syntax for type uuid`. Free plans
leave `paymentIntent` undefined ([`:250`]) and omit the field, which is why only paid plans broke.
Verified end to end against the live prod database: the column was `uuid`, the cast of a real Stripe
id from the Stripe dashboard failed with that exact error, and `challenges` held 0 rows.

Stage was unaffected because its column is `character varying` — a hand-applied `ALTER TABLE` that
was never captured as a migration, despite both databases sitting at the same `SequelizeMeta` state.
Recorded as `known-issues.md` #14; the wider schema has **not** been diffed yet.

- **`migrations/031-fix-payment-intent-id-type.js` (new)** — `ALTER COLUMN … TYPE VARCHAR(255)
  USING payment_intent_id::text`. Lossless (existing values are `NULL` or UUID-shaped) and a no-op
  on stage. `down` nulls non-UUID values before casting back, since the reverse is not total.
- **`models/Challenge.ts`** — `payment_intent_id`: `DataTypes.UUID` → `DataTypes.STRING`, matching
  `payments.stripe_payment_id` / `payments.payment_intent`, which were always `STRING`.
- **`middleware/errorHandler.ts`** — 5xx now `console.error`s method, URL, message, and stack. The
  response body is still the sanitized `"Internal Server Error"`, so nothing new leaks to clients.
  Previously a 500 produced *only* a morgan access line, so the cause was unrecoverable from
  `heroku logs` — this is what made the bug expensive to find.
- **`mobile/services/challenge.service.ts`** — the error path read `body.message`, but the backend
  shape is `{ error: { message } }`, so it never matched. Now reads `data.message` then
  `error.message`, matching `apiFetch`.
- **`mobile/screens/create-challenge/InviteParticipants.tsx`** — surfaces the server message instead
  of a fixed string, falling back to "Failed to publish challenge" for the opaque 500 body. Real 4xx
  messages (e.g. the free-plan custom-cards 403) now reach the user.

**Docs:** `data-model.md` column type corrected; `known-issues.md` #14 (drift) and #15 (this bug,
resolved) added.

**Not done:** the migration is written but **not deployed** — it applies on the next release to
`prod` (Heroku runs `db:migrate` in the release phase). The stage/prod schema diff (#14) is open.

## 2026-07-29 — Clear all 55 mobile ESLint errors (unblocks `Mobile / validate` lint step)

**Workflow:** 2 (bug fix). **Apps:** mobile.

`npm run lint` inside `apps/mobile` failed CI with **55 errors / 113 warnings**. (The root
Turbo `npm run lint` was already clean — it only covers backend/admin/web; `apps/mobile` is not a
workspace member and lints separately.) Now **0 errors / 112 warnings**; `eslint` exits 0, since
warnings don't fail the run. Warnings (`curly`, `quotes`, `no-inline-styles`, …) were deliberately
left alone to keep the diff scoped to what breaks CI.

- **Config:** `apps/mobile/.eslintrc.js` adds `env: { es2021: true }` — `index.js` uses `globalThis`
  (ES2020, supported by Hermes) and the `@react-native` preset didn't declare it.
- **Dead code removed** (each verified to have no live consumer first): `Modal`'s `showBackdrop` prop
  (no caller); `WelcomeModal`'s `onClose` prop (its one caller passed `() => {}`);
  `ChallengeCard.formatDayName`; `ProfileIcon`'s never-set `uploading` state and its
  `getImageSource`/`useMemo` double-indirection; `useBoardSetup`'s `refreshData` prop (dead through
  the whole chain — destructured in `Bingo.tsx`, passed down, never read); `useWhatsNextTutorial`'s
  `shouldShow` prop (the screen does the gating itself); `WeekSection`'s `isWeightLossChallenge`
  prop; `Chat`'s unused `insets`; unused `get` params in four Zustand stores.
- **`react-hooks/rules-of-hooks`** in `PlayChallengeNavigator`: the HOC returned an anonymous
  `(props) => …`, which the rule can't recognize as a component. Named it
  `WithPlayChallengeLayout` and returned it — behavior identical.
- **`react-hooks/exhaustive-deps` (37 errors)** — resolved case by case, not by blanket dep-adding:
  - Stable `useRef(new Animated.Value(…)).current` handles added to deps in six modals — a no-op.
  - `useAuth` (8) and `useUser` (5): the functions were recreated every render, so the `useMemo`
    wrapping each hook's return value **never actually memoized**. Wrapped each in `useCallback`;
    the memo now works as intended.
  - `toast.provider`: `clearTimer`/`startTimer` were unmemoized and `startTimer` called `hide()`
    before its declaration. Reordered to `clearTimer` → `hide` → `startTimer`, all `useCallback`.
  - `useChallengeUpdates`: copied `subscriptionsRef.current` into a local at effect start and used
    it in the cleanup (the ref is a never-reassigned `Map`, so this is equivalent).
  - `useBingoData`: added the missing `selectedChallenge` primitives to both callbacks (fixes a
    real stale-closure — `status`/`category_id` changes didn't refresh them); dropped the
    `if (showWelcomeModal)` guard around `setShowWelcomeModal(false)` (React bails on a same-value
    set, so behavior is unchanged and the dep disappears); narrowed a `!selectedChallenge` check to
    `!selectedChallenge?.id`, which is already a dep.
  - `useCards`/`useCategories`: added the real deps after confirming they terminate — a **failed**
    fetch leaves the data reference untouched, so the guarded effect can't loop.
  - `InviteModal`: added `getPlanById`, which also fixes `isAtLimit` staying stale at 0 when the
    memo ran before plans loaded.
  - Removed `user` as an unnecessary dep in `useMessages.send` and `Chat.renderItem` (unused in
    both); `user` then became an unused binding in `useMessages` and was dropped.
- **Two effects kept their dep arrays**, with a one-line `eslint-disable-next-line` stating why —
  adding the deps would have caused real regressions:
  - `ChallengesList` auto-navigation: depending on `lastChallengeId` would re-fire the effect right
    after a card tap sets it and null it back out, breaking last-challenge resume.
  - `Profile` initial-mode effect: depending on `user` would reset `mode` out from under an
    in-progress edit.
- **Verified:** `npx eslint .` → 0 errors. `npx tsc --noEmit` → the same **7 pre-existing** baseline
  errors as before (known-issues #1), none introduced.
- **Not fixed (pre-existing, separate):** `npm test` still fails — see new known-issue #13. The
  `Mobile / validate` job stays red until that is addressed.

## 2026-07-22 — Mobile multi-environment config (dev / stage / prod)

**Workflow:** 1 (new capability). **Apps:** mobile.

`apps/mobile` had no environment system — hardcoded backend/keys and a single committed Firebase
config pointing at the old `health-bingo-a4f88` project. Added a build-time config swap keyed on
`APP_ENV`, so TestFlight/Play-internal builds ship **stage** and App-Store/Play-production builds ship
**prod**, while **dev is unchanged**. Stage and prod share the store bundle id (they can't differ by
flavor — same store app record), so config is swapped in place rather than via flavors/schemes.

- **New:** `apps/mobile/env/{dev,stage,prod}/{google-services.json,GoogleService-Info.plist,app.json}`
  (dev = current values; stage/prod = `REPLACE_ME_*` placeholders + `env/README.md`);
  `apps/mobile/scripts/set-env.mjs`; generated `apps/mobile/src/config/env.generated.ts` + barrel
  `src/config/index.ts`.
- **Moved:** `config.ts` + `env.generated.ts` from `src/constants/` to a new `src/config/` folder
  (+ barrel `src/config/index.ts`); `config.ts` re-exports the env-varying values from `./env.generated`
  (same export names). All consumers now import config symbols from `../config` (mixed imports in
  `SignIn.tsx` / `PayChallenge.tsx` were split), and `src/constants/index.ts` no longer re-exports
  config — config is fully out of `constants`.
- **Modified:** `package.json` gains `env:{dev,stage,prod}` scripts; `Fastfile`'s `build_and_upload`
  lanes run `set-env` first (`beta`→stage, `release`→prod).
- **No native change:** the iOS plist / Android `google-services.json` are read from fixed paths, so an
  in-place file swap suffices. No `mobile.yml` change.
- **Verified:** `set-env stage`/`dev` swap correctly; `tsc --noEmit` adds no new errors over baseline.
- **Docs:** rewrote the "multi-environment mobile config" section of `firebase-setup.md`; added
  `set-env` note to `deployment.md`; expanded `modules/mobile.md` Native config; new
  `features/mobile-environments.md` + `decisions/0005-mobile-env-config.md`; Document Map updated.
- **Prerequisite:** drop the real Stage/Prod Firebase files + prod backend/Stripe/Google values into
  `env/stage` and `env/prod` before releasing.

## 2026-07-22 — Fix Heroku release-phase migration failure (`sequelize-cli: not found`)

**Workflow:** 2 (bug fix). **Apps:** backend.

A Heroku `release` phase failed with `sh: 1: sequelize-cli: not found` (exit 127) running
`npm run db:migrate`. Root cause (known-issue #12): `sequelize-cli` was a backend **devDependency**,
and Heroku prunes devDeps after build, so the release migration could only run on apps that had the
`NPM_CONFIG_INCLUDE=dev` config var set — this app didn't.

- **Moved** `sequelize-cli` (`^6.6.2`) from `devDependencies` to `dependencies` in
  `apps/backend/package.json` — the sanctioned permanent fix. Release migrations no longer depend on
  `NPM_CONFIG_INCLUDE=dev`.
- **Synced** the root `package-lock.json`.
- **Docs:** marked known-issue #12's devDep item RESOLVED; removed the now-obsolete
  `NPM_CONFIG_INCLUDE=dev` requirement from `docs/deployment.md` (config-var list, Heroku note, and
  first-time checklist).

## 2026-07-21 — Add public account/data-deletion page (Google Play Data safety fix)

**Workflow:** 1 (new capability). **Apps:** web.

Google Play rejected the update twice under the **User Data – Account Deletion Requirement**: the
account-deletion and data-deletion links entered in the Play Console Data safety form were broken
(the marketing site had no such page). The app already deletes accounts in-app
(`DELETE /api/user/me`, Profile → Delete Account) and the privacy policy mentions deletion, but
Google requires a **publicly reachable web page** for the request.

- **Added** `apps/web/src/pages/delete-account.astro` — public `/delete-account` page documenting the
  in-app delete steps, the email-request fallback (`support@healthbingo.com.au`, 30-day action
  window), the live-hosted-challenge block, and what data is deleted vs. retained. Prose styled to
  match `privacy.astro`.
- **Added** `Delete Account` → `/delete-account` to `FOOTER_LINKS` in `apps/web/src/config/site.ts`
  so the page is linked site-wide.
- **Docs:** updated `docs/modules/web.md` pages table.
- **Verified:** `astro check` clean (24 files, 0 errors).
- **Action required (manual, outside the repo):** in Play Console → App content → Data safety, set
  **both** the account-deletion URL and the data-deletion URL to
  `https://www.healthbingo.com.au/delete-account` (must match `SITE.url`), then resubmit. The page
  must be live on the deployed site before resubmitting.

## 2026-07-21 — Remove the admin-chat feature (toolbox / OpenAI) end-to-end

**Workflow:** 2 (feature removal). **Apps:** backend, admin.

Removed the entire admin-chat assistant, which existed only to expose `@toolbox-sdk/core`
(MCP-style) read-only DB tools to an OpenAI chat loop. Both consumers (`backend`, `admin`) and all
supporting config/docs are gone. Backend + admin typecheck clean (`turbo run check`).

- **Backend — deleted:** `services/adminChat.{service,constants,normalize}.ts`,
  `controllers/adminChat.controller.ts`, `routes/adminChat.route.ts`, `schemas/adminChat.schema.ts`,
  `types/adminChat.types.ts`, `types/toolbox-sdk-core.d.ts` (the now-empty `src/types/` dir was
  removed).
- **Backend — unwired:** dropped the `adminChatRoutes` import + `/admin-chat` mount from
  `routes/index.ts`, the `adminChat.schema` re-export from `schemas/index.ts`, and the
  `openai`/`toolbox` fields (+ `// OpenAI` block) from `config/env.ts`. Removed `@toolbox-sdk/core`
  and `openai` from `apps/backend/package.json` (both were admin-chat-only) and regenerated the root
  `package-lock.json`. Stripped the `Admin Chat (OpenAI + MCP Toolbox)` block from `.env.example`,
  the `mcp-toolbox/` ignore from `.gitignore`, and the Admin-Chat env section from
  `apps/backend/README.md`.
- **Admin — deleted:** `pages/AdminChat.tsx`, `services/adminChatService.ts`, `types/adminChat.ts`,
  `utils/adminChat{Format,FollowUp}.ts`, `components/AdminChatFollowUpPanel.tsx`, and the now-unused
  `pages/ComingSoon.tsx` (admin-chat was its only consumer).
- **Admin — unwired:** removed the `/admin-chat` route + commented `AdminChat`/`ComingSoon` imports
  from `App.tsx`, the `adminChat` barrel export from `types/index.ts`, the `Admin Chat` nav item +
  now-unused `Bot` icon + dead `comingSoon` flag/badge from `Sidebar.tsx`, and the `admin-chat`
  path/title mappings from `MainLayout.tsx`.
- **Docs:** removed the feature from `architecture.md`, `modules/backend.md` (controllers/services/
  schemas/types tables + toolbox "Other" note), `modules/admin.md` (routes/utils/services/types/
  components + fixed the `/` route row which wrongly cited the deleted `ComingSoon.tsx`), `api.md`
  (dropped `POST /api/admin-chat`), `conventions.md` (comment example), `known-issues.md` (resolved
  file-split notes for the deleted files), and both READMEs.

## 2026-07-19 — Docs: full code↔doc audit (node16, web hero, mobile types)

**Workflow:** 3 (document sync — no product code touched). **Apps:** none (docs only).

Swept every module/feature doc against the current source tree. Verified the countable claims all
still hold (migrations 30 / seeders 3 / domain modules 17 / award-point values / route map / all
feature-doc file references resolve), then fixed the drift that had accumulated:

- **`docs/modules/backend.md` (Jobs)** — `startJobScheduler()` is now `async` and loads node-cron via
  a dynamic `await import('node-cron')` (needed under `node16` module resolution); documented the
  dynamic import and the sequential `runDailyJobs` order (commit `772aab9`).
- **`docs/modules/packages.md` (`@healthbingo/tsconfig`)** — `node.json` now uses
  `module`/`moduleResolution: node16` (deliberate move off the deprecated `node10` to unblock a clean
  `npm ci`); dropped the now-inaccurate "behavior-neutral" framing and tied it to the scheduler's
  dynamic import.
- **`docs/modules/web.md`** — the landing hero switched from a static `<Image src=hero-app.png>` to an
  autoplaying `public/` **`<video>` reel** (`hero-reel.mp4` + `hero-poster.png`) with a
  `prefers-reduced-motion` pause `<script>`. Corrected the "zero JS" responsibilities claim, rewrote
  the `/` page row, and split the Assets section into `src/assets/` vs `public/` — flagging
  `hero-app.png` as now-dead and `SITE.ogImage → /og-default.png` as a **broken reference** (file
  absent from `public/`).
- **`docs/conventions.md`** — removed the stale `*.interface.ts` backend suffix (0 such files remain;
  domain types now live in `@healthbingo/domain`, flat and suffix-less).
- **`docs/modules/mobile.md`** — added a missing **`src/types/` section** (8 previously-undocumented
  type modules), noting the local re-declaration drift vs `@healthbingo/domain` and that
  `participant.type.ts` is omitted from the barrel.
- **`docs/known-issues.md` §11** — logged the two new web asset findings (broken OG image, dead
  `hero-app.png`).
- **`CLAUDE.md` (Workflow 3)** — codified the doc purpose ("docs exist so an AI can understand the
  current project + status") and the **three doc-sync rules** to apply on every code↔doc sync: add
  missing docs, update stale docs, remove docs that no longer help.

## 2026-07-17 — Docs: mobile CI/CD confirmed green end-to-end (TestFlight + Play internal)

**Workflow:** 2 (doc sync — status update, no code touched). **Apps:** none (docs only).

The mobile Fastlane pipeline completed a **clean automated CI run** that built, signed, and
auto-submitted **both** apps with no manual intervention: iOS → TestFlight and Android → Google
Play internal testing. Updated `docs/known-issues.md` to reflect the new reality:

- **#1** — mobile native builds now run in CI (iOS archive/export + Android Gradle bundle);
  the "native builds not run here" gap is closed for mobile.
- **#12 "Mobile CI/CD credentials — partially provisioned" → "GREEN 2026-07-17."** The previously
  "still missing" credentials are all provisioned: Apple App Store Connect API key
  (`APP_STORE_CONNECT_API_KEY_ID`/`_API_ISSUER_ID`/`_API_KEY_BASE64`) generated, and all five
  Android secrets set with Android signing + the Play Console internal track configured.
- **#12 rbenv/launchd concern** — confirmed OK: the launchd runner's `bundle install` ran with no
  extra `PATH` setup on the Mac VDS (the machine had prior local app builds, so rbenv was in place);
  kept the from-scratch-rebuild caveat as a note.

**Still open (unchanged):** Mac VDS remains a single point of failure for iOS ships with no
redundant runner / monitoring (#12); Cloudflare Pages + Heroku-24 Node 24 deploy smoke-test (#12).
`docs/deployment.md`'s required-secrets table needed no change (it's a reference, not a status).

Also re-audited **#6 (Firebase key)**: code path confirmed env-var-only ([env.ts:52-55]), and the
dead local `*-firebase-adminsdk-*.json` is now deleted from the tree — marked those resolved. But
the key is **still recoverable from git history** (`d7a544e`) and **has not been rotated** (confirmed
with the maintainer), so it remains a **live credential** and stays the top open security item.

Authored **`docs/firebase-setup.md`** — a step-by-step guide for standing up separate stage +
production Firebase projects: a non-technical client-facing section (create both projects, add the
developer as Owner) and a developer post-invite checklist (create Realtime Database, generate the
service-account key → the four `FIREBASE_*` values, register Android `com.healthbingo` / iOS
`com.healthbingo.app`, upload the APNs key, set Heroku config vars per env). Derived the required
Firebase products (RTDB + FCM) and app IDs from `firebase.service.ts` / the mobile native config.
Flagged the unresolved **multi-environment mobile config** (single committed `google-services.json` /
`GoogleService-Info.plist`) and tied the new-prod-project path to retiring the leaked-key exposure
(#6). Added the doc to the `CLAUDE.md` Document Map.

**Workflow:** 1 (new capability — mobile CI/CD deploy mechanism). **Apps:** mobile, CI (docs +
workflow only; no product code touched).

`apps/mobile/fastlane/{Fastfile,Appfile,Matchfile}` were missing (`docs/known-issues.md`
previously flagged this as deliberately deferred). Authored them, and moved the `ios` deploy job
in `.github/workflows/mobile.yml` from GitHub-hosted `macos-14` onto the team's own Mac VDS as a
self-hosted runner, since GitHub-hosted macOS runners are the costliest/most-limited runner class
and the team now owns persistent Mac hardware:

- `fastlane/Fastfile`: `android beta/release` lanes build a signed AAB (reusing the existing
  `MYAPP_UPLOAD_*` Gradle signing properties in `android/app/build.gradle`) and upload via
  `upload_to_play_store` (`internal`/`production` track); `ios beta/release` lanes use
  `app_store_connect_api_key` + `match` (readonly) + `build_app` + `upload_to_testflight` /
  `upload_to_app_store`. `setup_ci` runs in `before_all` to use a temporary keychain per run —
  necessary on a persistent self-hosted runner where the login keychain isn't wiped between builds.
- `fastlane/Appfile` / `Matchfile`: bundle ID `com.healthbingo.app` (iOS) / `com.healthbingo`
  (Android); `match` type `appstore` (covers both TestFlight and App Store).
- `apps/mobile/Gemfile`: added `fastlane` and `base64` (the latter because Ruby 3.4+ made it a
  bundled, not default, gem — same class of issue as the existing `nkf` fix).
- `.github/workflows/mobile.yml`: `android` job → `ubuntu-latest` (no macOS dependency — no reason
  to occupy the Mac VDS); `ios` job → `runs-on: [self-hosted, macOS, xcode]`. Added `APPLE_TEAM_ID`
  to the `ios` job env and the deployment secrets table.
- New `docs/decisions/0004-self-hosted-macos-runner.md`; `docs/deployment.md` gained a full
  self-hosted-runner setup + security-hardening + maintenance section; `docs/known-issues.md`
  updated to reflect what's authored vs. what's still pending (runner registration, match repo
  bootstrap, secrets) and flag the Mac VDS as a single point of failure.

**Not done in this session (deliberately deferred, tracked in `docs/known-issues.md`):** actually
registering the Mac VDS as a runner, installing Xcode/Ruby on it, bootstrapping the `match` cert
repo, and adding the real secret values to GitHub — those require hands-on access to the physical
machine and Apple/Google credentials.

## 2026-07-10 — Backend: sync `apps/backend/README.md` with current code

**Workflow:** 3 (refactor — document sync). **Apps:** backend (docs only).

The backend app README had drifted from the codebase. Corrected it to match reality:

- **Node** `>=18` → `>=22.9.0` (matches `package.json` engines; repo runs Node 24.13.1).
- **Package manager**: removed Yarn references — the repo is npm-workspaces + Turborepo, there is no
  `yarn.lock`. Rewrote Quick Start and Scripts to use `npm install` / `npm run …` and the real
  scripts (`db:migrate`, `db:seed`, `db:reset`, `lint:fix`, and `build` running `copy-assets`).
- **Project structure**: replaced the fictional empty `interfaces/` and non-existent in-app `docs/`
  folder with the actual `src/` layout — `config/`, `constants/`, `jobs/`, `schemas/`, `types/`,
  and `scripts/copy-assets.js`. Env template is `.env.example` at the app root (not `docs/env.example`).
  Pointed readers to the repo-root `docs/` as canonical.
- **Validation**: corrected "express-validator" → Joi (`express-joi-validation`).
- Added the integration surface (Stripe, Apple IAP, Firebase, AWS S3, Google/Apple sign-in, email)
  to the tech stack and a pointer to `.env.example` for the full env var list.

Docs only; no code or behaviour change.

## 2026-07-10 — Backend: doc↔code sync; restore accidentally-deleted `database/config.js`

**Workflow:** 3 (refactor — document sync). **Apps:** backend + docs.

Audited the uncommitted backend working tree against the docs and found three drifts:

- **Regression fixed — `src/database/config.js` was deleted but is still required.** `.sequelizerc`
  (unchanged) points `sequelize-cli` at `src/database/config.js`, and the `db:migrate` / `db:seed` /
  `db:reset` scripts all run through it. The file's deletion (staged in the working tree) would have
  crashed every migration/seed command. The same-day changelog entry below explicitly documents
  config.js as **staying** (CLI-only), so the deletion was an accidental/incomplete cleanup. Restored
  it verbatim from its committed version (`d7a544e`); verified `node -e "require('./src/database/config.js')"`
  loads and `tsc --noEmit` passes.
- **`constants/challenges.ts` was undocumented.** New file exporting `FINISHING_GRACE_HOURS = 24`.
  Added it to the `constants/` row of `modules/backend.md`.
- **`moveFinishingChallenges.ts` description was wrong.** The job now reads `FINISHING_GRACE_HOURS`
  from `constants/challenges.ts` (previously `process.env['FINISHING_GRACE_HOURS']`), and it promotes
  challenges from `FINISHING` → `FINISH` after the grace window — not "moves into the finishing state."
  Corrected the jobs table in `modules/backend.md` and corrected the prior changelog entry, which had
  listed this job among those migrated to `import { env }` (it moved off `process.env` to a constant,
  and `FINISHING_GRACE_HOURS` is no longer an environment variable).

No behaviour change beyond restoring the migration CLI to working order.

## 2026-07-10 — Backend: centralize env in a `config/` module; Firebase credential from discrete env vars

**Workflow:** 3 (refactor). **Apps:** backend + docs.

Introduced a single source of truth for backend configuration under `apps/backend/src/config/`:
- `env.ts` calls `dotenv.config()` then exports a typed `env` snapshot of **every** backend
  environment variable (defaults applied). Calling `dotenv.config()` before building the snapshot
  also fixes a latent ordering bug: modules that read env at load time (e.g. `middleware/rateLimiter.ts`)
  previously ran before `index.ts`'s `dotenv.config()` and silently fell back to defaults in local dev.
- The Firebase admin credential is now assembled **inside `env.ts`** as `env.firebaseServiceAccount`
  — a `ServiceAccount` built **purely from env vars** `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`,
  `FIREBASE_PRIVATE_KEY` (un-escaping `\n`). The prior `firebaseCredentials.ts` and its file/inline
  resolution (`FIREBASE_SERVICE_ACCOUNT`, `FIREBASE_SERVICE_ACCOUNT_PATH`, local key file) were
  **deleted**.
- `index.ts` re-exports `env`.
- `services/firebase.service.ts` `initializeApp()` now reads `env.firebaseServiceAccount` directly.

Migrated all backend consumers off raw `process.env` to `import { env } from '../config'`:
`index.ts`, `utils/jwt.ts`, `middleware/{auth,rateLimiter,errorHandler}.ts`,
`services/{firebase,stripe,s3,email,googleAuth,appleAuth,appleIap,adminChat}.service.ts`,
`constants/plan.ts`, and `database/index.ts`. Behaviour is unchanged (same defaults, same guards).
(`jobs/moveFinishingChallenges.ts` also dropped `process.env`, but moved its grace window to the new
`constants/challenges.ts` `FINISHING_GRACE_HOURS` constant rather than to `env` — `FINISHING_GRACE_HOURS`
is no longer an environment variable.)

Also removed dead code from `index.ts`: a leftover **client-SDK** block (`firebase/app` +
`firebase/firestore`) that hardcoded an unrelated project config and exported an unused `firebaseDb`.
Dropped the now-orphaned `firebase` (client) dependency from `apps/backend/package.json`; the backend
uses only `firebase-admin`.

Follow-up cleanups: removed the redundant `dotenv.config()` from `index.ts` (it now imports `env`,
which loads dotenv). Refactored `database/index.ts` to stop importing `config.js` and instead build
the Sequelize instance directly from the central `env` (`env.databaseUrl`, `env.nodeEnv`), dropping
its own `dotenv`/`process.env` and the `@ts-expect-error`; also removed a vestigial dev-only
"Database synchronized." log that no longer reflected any sync. `config.js` **stays** as a
CLI-only config for `sequelize-cli` (which loads it in Node without TypeScript) and now duplicates
the dialect/SSL settings — an accepted tradeoff for keeping the TS runtime free of the JS import.
`env.ts` is now the sole runtime dotenv loader (plus `config.js` for the CLI).

Updated `.env.example` (Firebase section → the three `FIREBASE_*` vars) and docs
(`modules/backend.md`, `conventions.md`, `known-issues.md`, `deployment.md`, `features/chat.md`).
Verified: backend `tsc --noEmit` passes. **Outstanding (ops):** the now-unused in-tree
`*-firebase-adminsdk-*.json` should be deleted, and the historically-committed key rotated.

## 2026-07-10 — Backend: load Firebase admin key from env, stop tracking the key file (security)

**Workflow:** 2 (bug fix — security). **Apps:** backend + docs. **Resolves:** `known-issues.md` #6
(Firebase admin service-account key).

The backend no longer `require()`s the in-tree service-account JSON. New
`apps/backend/src/config/firebaseCredentials.ts` `loadFirebaseServiceAccount()` resolves the
credential in precedence order: `FIREBASE_SERVICE_ACCOUNT` (raw JSON or base64) →
`FIREBASE_SERVICE_ACCOUNT_PATH` → a local `*-firebase-adminsdk-*.json` (dev only), throwing a clear
error when none is set. `services/firebase.service.ts` `initializeApp()` now calls the loader
(dropping the `require` + `eslint-disable` + redundant null-check); the passed object shape is
unchanged, so `admin.credential.cert()`/`databaseURL` behaviour is identical.

Removed the key from tracking (`git rm --cached
apps/backend/src/config/health-bingo-a4f88-firebase-adminsdk-fbsvc-2ea199d779.json`) and added
`apps/backend/src/config/*firebase-adminsdk*.json` to `.gitignore` (working-tree file kept for dev).
Documented `FIREBASE_SERVICE_ACCOUNT` / `FIREBASE_SERVICE_ACCOUNT_PATH` in `apps/backend/.env.example`
and the deploy config-var list in `docs/deployment.md`; updated `modules/backend.md` + `features/chat.md`.
Verified: backend `tsc --noEmit` and `eslint` on the changed files pass. **Outstanding (ops):** the key
is already in git history (`d7a544e`) — must be rotated in Firebase and set as a deploy config var.

## 2026-07-10 — Admin: make backend URL configurable via env

**Workflow:** 2 (feature update). **Author:** Claude. **Apps:** admin.

`apps/admin/src/config/index.ts` `API_BASE_URL` no longer hardcodes the backend URL. It now reads
`import.meta.env.VITE_API_BASE_URL`, falling back to `http://localhost:3000` when unset — so no
consumer (`apiClient`, `authService`) changes. Added `apps/admin/src/vite-env.d.ts` to type the env
var and pull in Vite client types, and `apps/admin/.env.example` documenting the variable. Updated
`docs/modules/admin.md` core-plumbing table. Verified with `npm run check --workspace
@healthbingo/admin` (`tsc -b`) — passes.

## 2026-07-10 — Refactor: doc↔code sync audit (post Node-24 pass)

**Workflow:** 3 (refactoring — document sync). **Author:** Claude. **Apps:** docs only.

Audited all docs against the current tree (module docs, `api.md`, `conventions.md`, `README.md`,
`architecture.md`) after the same-day Node-24 + consistency passes. Verified structure/counts against
source: backend controllers (15), services, jobs, models (12), migrations (30), seeders (3); admin
pages (9), stores (5), `ui/` primitives (50); web pages/components/Pages-Function; mobile services
(15+barrel), stores (10+barrel); `api.md` route map still matches `auth.routes.ts`. Codebase is in
good sync — fixed **three stale references** found:

- **`known-issues.md` #3** — TypeScript versions were stale (`5.3.3 backend / 5.5.3 admin`). Corrected:
  TS is now **unified at `^5.6.3`** across all workspace members (mobile stays `5.0.4`, RN-locked);
  `@types/node` `^24` on backend + admin. Narrowed the "genuine drift" to React (19/18) and ESLint (8/9).
- **`modules/backend.md`** — schema count "14 Joi schema modules" corrected to **13** (verified
  `src/schemas/*` = 13 modules + the `index.ts` barrel).
- **`modules/admin.md`** — the `Procfile` line still carried an `[UNKNOWN — needs verification]`
  deployment-target marker; resolved to the known reality (admin → **Cloudflare Pages**; the
  `web: npm start` Procfile is a legacy Heroku artifact — cross-linked to `deployment.md` + #12).

No code changed; no verification build needed (docs-only). Nothing new logged to `known-issues.md`.

## 2026-07-10 — Migrate: Node 20 (EOL) → Node 24 LTS

**Workflow:** 2 (platform change). **Author:** Claude. **Apps:** all workspace members + `apps/mobile`, root, docs.

Follows the same-day consistency pass. Moves the whole repo off end-of-life Node 20 onto **Node 24 LTS**
(Active LTS since Oct 2025, supported to ~2028) — also the developer's local version, so
local = CI = `engines` = hosting are now aligned on one major.

- **Version pin:** `.nvmrc` / `.node-version` `20.18.1 → 24.13.1`. CI workflows read these via
  `node-version-file`, so no workflow edits needed.
- **`engines.node` floor:** `>=20.17.0 → >=22.9.0` on root, backend, admin, web, `packages/domain`,
  `packages/utils`, and `apps/mobile`. Floor kept at `22.9.0` (not `24`) so it drops dead Node 20,
  satisfies `npm@11.8.0` (`^20.17.0 || >=22.9.0`), and lets Heroku still resolve to the latest 24.x
  while staying resilient. `tsconfig`/`eslint-config` (config-only) intentionally omit `engines`.
- **`@types/node`:** backend + admin `^20.19.0 → ^24.0.0` to match the runtime. `npm install` clean
  (no `EBADENGINE`); `npm run check` 7/7 pass; `npm run lint` 0 errors — no type fallout from the bump.
- **No hosting-config pins to chase:** repo has no Dockerfile / `runtime.txt` / `wrangler.toml` /
  `.tool-versions`; hosting Node derives only from `.node-version` (Cloudflare Pages) and `engines`
  (Heroku).
- **Docs synced:** `README.md`, `docs/conventions.md`, `docs/modules/backend.md`,
  `docs/architecture.md`, `docs/deployment.md`; known-issue #12 EOL-migration item marked **DONE**.
- **Follow-up before prod:** smoke-test the first Cloudflare Pages + Heroku-24 deploy on a branch to
  confirm both build images resolve Node 24 (the one thing not verifiable locally). RN 0.78 on Node 24
  is expected fine (needs ≥18).

## 2026-07-10 — Refactor: monorepo config consistency pass (post repo-merge)

**Workflow:** 3 (refactoring). **Author:** Claude. **Apps:** all workspace members + `apps/mobile`, root config, docs.

Swept every app/package for drift left over from the pre-monorepo separate repos and unified it.

- **Node version.** `.nvmrc` was still `20.16.0` — *below* the `engines` floor and the missed piece of
  known-issue #12's 2026-07-09 resolution. Bumped to `20.18.1` to match `.node-version` / CI / Heroku.
  Decision: keep `engines` a **floor** (`>=20.17.0`), not a pin, so both CI's `20.18.1` and a dev's
  newer Node (e.g. 24.x) satisfy it without `EBADENGINE`. Node 20 EOL (2026) → Node 22 migration
  remains a tracked follow-up (known-issues #12), deliberately out of scope here.
- **`engines` unified.** Was declared only on root + backend (`>=20.17.0`), with admin (`>=18`,
  `npm>=9`), mobile (`>=18`), web/domain/utils undeclared. Now `>=20.17.0` on backend, admin, web,
  `packages/domain`, `packages/utils`, and `apps/mobile`. (Pure-config packages `tsconfig`/`eslint-config`
  ship no runtime code → intentionally left without `engines`.)
- **Dependency drift.** `typescript` aligned to `^5.6.3` in backend (was `^5.3.3`) and admin (was
  `^5.5.3`), matching web/domain/utils. `@types/node` aligned to `^20.19.0` in backend (`^20.10.5`) and
  admin (`^22.5.5` → matches the Node 20 runtime). Mobile's RN-locked pins (`typescript 5.0.4`) untouched.
- **Backend undeclared dep.** `apps/backend/.eslintrc.js` extends `@healthbingo/eslint-config/node` but
  never listed it in `devDependencies` (worked only via hoisting). Added `"@healthbingo/eslint-config": "*"`.
- **`.gitignore` centralized.** Folded the few unique entries (`*.tsbuildinfo`, `coverage/`, `.eslintcache`,
  `dist-ssr`, `*.local`, `*.tgz`, `byterover-rules`, `apps/backend/mcp-toolbox/`, vite timestamp logs)
  into the root `.gitignore`, then deleted the redundant `apps/backend|admin|web/.gitignore`. Kept
  `apps/mobile/.gitignore` (standalone, non-workspace project).
- **Verified.** `npm install` (lockfile updated, purged the stale `20.16.0` backend engine entry) →
  `npm run check` 7/7 pass → `npm run lint` 0 errors.
- **Docs synced:** stale `20.16.0` references corrected in `README.md`, `docs/conventions.md`,
  `docs/modules/backend.md`, `docs/architecture.md`; `docs/deployment.md` `engines` scope updated.
- **Noted, not changed (out of scope):** `apps/web` has no `lint` script (Turbo skips it); no shared
  Prettier config (only mobile pins `prettier 2.8.8` via RN).

## 2026-07-10 — Fix: `npm run check` failed on admin `SortableTable` (TS2322)

**Workflow:** 2 (bug fix). **Author:** Claude. **Apps:** `apps/admin`.

- **Symptom:** `npm run check` failed — `SortableTable.tsx:226` TS2322: `T[keyof T]` not assignable to `ReactNode`.
- **Root cause:** regression from the 2026-07-09 lint fix. Narrowing the generic constraint to `object`
  and the `render` value to `T[keyof T]` meant the no-`render` fallback branch
  (`row[column.key] ?? '-'`) was no longer provably a valid `ReactNode` (`T[keyof T]` can be any type).
  `tsc --noEmit` (`check`) is stricter than the lint pass, so it surfaced only now.
- **Fix:** cast the fallback branch to `React.ReactNode`. Columns without a `render` are expected to
  hold primitives, and any custom rendering already goes through `render`; no consumer changes.
- **Result:** `apps/admin` `tsc -b` clean; `npm run check` passes.

**Tooling (same session):** admin gained a `check` script (`tsc -b`) in `apps/admin/package.json`, so
it now participates in the root Turbo `npm run check` fan-out alongside backend and web. The CI
workflow's separate post-build "Typecheck (admin)" step was removed (now redundant) and the
remaining `npm run check` step was relabeled to reflect all three apps. Docs synced: `CLAUDE.md`
"Verify a change" note, `docs/deployment.md` CI gate, `docs/modules/admin.md` scripts list.

## 2026-07-09 — Fix: clear lint errors blocking the CI gate (backend + admin)

**Workflow:** 2 (bug fix). **Author:** Claude. **Apps:** `packages/eslint-config`, `apps/backend`, `apps/admin`.

- **Symptom:** `npm run lint` failed — 36 errors in `@healthbingo/backend`, 4 in `@healthbingo/admin`.
- **Root cause (backend indent churn):** `./node` preset enabled **both** core `indent` and
  `@typescript-eslint/indent`. They disagree irreconcilably on TS generics (`ChallengeCategory` type
  params, `payment.service` multi-line generic returns) and `switch` cases, so `--fix` could never
  converge. **Fix:** removed the deprecated `@typescript-eslint/indent`; set core
  `indent: ['error', 2, { SwitchCase: 1 }]` (matches the one existing switch in `payment.controller`).
- **Root cause (unused-var errors):** the preset lacked `^_` ignore patterns, so the codebase's
  underscore convention (`_next`, `_title`, `password: _`) was flagged. **Fix:** added
  `argsIgnorePattern`/`varsIgnorePattern`/`caughtErrorsIgnorePattern` = `^_` to
  `@typescript-eslint/no-unused-vars`. These two config changes cleared 33 of the 36 backend errors
  with zero source edits (`./node` is backend-only — admin uses `./react`).
- **Backend source fixes (3):** `user.controller.ts` `deleteUserById` had an **empty catch** silently
  swallowing errors → now forwards `next(new AppError(error as Error, 500))` like its siblings (real
  bug fix); `database/index.ts` `@ts-ignore` → `@ts-expect-error`; `progress.service.ts` `getMyProgress`
  dropped a useless `try/catch` that only rethrew.
- **Admin `no-explicit-any` errors (4):** `SortableTable` generic constraint `Record<string, any>` →
  `object` and `render` value `any` → `T[keyof T]` (accurate to the call site, no consumer changes);
  `PromoCodeManagement.handleEdit` typed `PromoCode`; `bingoCardStore` persist `merge` param `any` →
  inferred `unknown` with a `Partial<BingoCardState>` cast. Verified `apps/admin` `tsc --noEmit` clean.
- **Result:** `npm run lint` passes (2/2 tasks). Remaining output is **warnings only** (backend
  `no-explicit-any`, admin `react-hooks/exhaustive-deps`) — non-blocking, pre-existing.
- **Docs:** `known-issues.md` "Backend lint debt" entry removed (resolved); `packages.md` `./node`
  rule notes added.

## 2026-07-09 — Fix: Node/npm engine mismatch broke the Cloudflare build

**Workflow:** 2 (bug fix). **Author:** Claude. **Apps:** repo-wide config.

- **Symptom:** first Cloudflare Pages build failed with `EBADENGINE` — `packageManager` pins
  `npm@11.8.0` (requires Node `^20.17.0 || >=22.9.0`), but the repo resolved to **Node 20.16.0**
  (EOL), so npm 11 refused to run. Same latent bug would break the Heroku backend deploy.
- **Fix:** added `.node-version` = `20.18.1` (single source read by Cloudflare + local + both CI
  workflows via `node-version-file`); bumped `engines.node` to `>=20.17.0` in root and backend
  `package.json`; switched the CI/mobile `actions/setup-node` steps from a hardcoded `20.16.0` to
  `node-version-file: .node-version`.
- **Docs:** `deployment.md` gains a "Node version" note and the validate-job Node reference now points
  at `.node-version`; `known-issues.md` §12 updated.

## 2026-07-09 — Feature: CI/CD pipeline & deployment topology

**Workflow:** 1 (new feature). **Author:** Claude. **Apps:** repo-wide (CI), `apps/backend` (Heroku
artifacts), `apps/mobile` (deploy workflow).

- **Added GitHub Actions:**
  - `.github/workflows/ci.yml` — validation gate on PR/push to `dev`/`main`/`prod`: `npm ci` → lint →
    check (backend `tsc` + web `astro check`) → build → admin `tsc -b`. Turbo-cached, concurrency-cancel.
  - `.github/workflows/mobile.yml` — PR lint/test for `apps/mobile/**`; on push to `main`/`prod`
    (mobile paths) or manual dispatch, runs Fastlane `beta`/`release` lanes for Android + iOS.
- **Heroku (backend):** added root `Procfile` (`web:` start backend, `release:` run migrations) and a
  `heroku-postbuild` script (`turbo run build --filter=@healthbingo/backend...`) so Heroku builds only
  the backend + its workspace deps from the repo root.
- **Deployment model:** backend→Heroku, web+admin→Cloudflare Pages deploy via each host's **native Git
  integration** (dashboard-configured, separate targets per env); Actions validates only. Mobile is
  deployed by Actions+Fastlane. Branch→env: `dev` local-only, `main`→stage, `prod`→production.
- **Docs:** new `docs/deployment.md` (canonical CI/CD + host setup + secrets) and ADR
  `docs/decisions/0003-cicd-and-deployment.md`; filled the deployment `[UNKNOWN]` in `architecture.md`;
  added the doc to the `CLAUDE.md` Document Map and a Deployment section to `README.md`.
- **Flagged (not changed):** `apps/admin/Procfile` is now legacy (admin → Cloudflare, not Heroku);
  backend has 36 pre-existing lint errors that keep the (intentionally blocking) CI lint gate red;
  Heroku release-phase migrations need `NPM_CONFIG_INCLUDE=dev`. All recorded in `known-issues.md`.
- **Verified:** `npm run check`, `npm run build`, and admin `tsc -b` pass on the current tree; the
  `heroku-postbuild` turbo filter resolves to backend + domain + tsconfig. `npm run lint` fails on the
  pre-existing backend debt above.

## 2026-07-09 — Refactor: doc↔code sync, comments rule, safe file-size splits

**Workflow:** 3 (refactoring). **Author:** Claude. **Apps:** `apps/backend`, `apps/admin`, `apps/web`,
`apps/mobile` (comment cleanup only). Scope was deliberately bounded to "safe files only" for the
line-budget rule (see `known-issues.md` §7); vendored shadcn/ui is exempt.

- **Doc↔code sync (web):** documented the previously-undocumented Cloudflare Pages Function
  `apps/web/functions/auth/apple/callback.js` (Sign in with Apple redirect relay for the mobile
  Android web-OAuth flow) — new sections in `modules/web.md` (Pages Functions, Assets) and
  `features/marketing-website.md` (§6). Corrected `modules/web.md`: Header/Footer now import
  `astro:assets` `<Image>` + `logo.png`/`icon.png` (was `icon`), FAQ count 14 → **17**, and the
  landing page's feature-check image imports.
- **Comments rule:** removed all block comments (`/* */`, `/** */`) from first-party source. Converted
  JSDoc blocks in `admin/src/lib/apiClient.ts`, `admin/src/pages/ComingSoon.tsx`,
  `web/src/config/site.ts`, `web/src/data/faqs.ts` and the `Seo.astro`/`StoreButtons.astro` prop docs to
  single-line `//` (or removed, with the explanation living in docs). Deleted 17 JSX section-label
  comments (`{/* … */}`) across 6 mobile files.
- **Safe file-size splits (behaviour-preserving, typecheck-verified):**
  - `backend/src/services/adminChat.service.ts` 468 → **233**: extracted `adminChat.constants.ts`
    (model/limits, `SYSTEM_PROMPT`, `STRUCTURED_RESPONSE_FORMAT`) and `adminChat.normalize.ts`
    (`normalizeFollowUp`, `normalizeStructuredResponse` + private helpers). Documented in `modules/backend.md`.
  - `admin/src/types/index.ts` 245 → **7**: split by domain into `auth/promo/bingoCard/common/revenue/
    challenge/adminChat.ts`; `index.ts` is now a re-export barrel (all 28 consumers import `@/types`,
    untouched). Documented in `modules/admin.md`.
- **Governance docs:** `conventions.md` now states the no-block-comment rule, the file-size budgets, and
  the shadcn/ui exemption; `known-issues.md` §7 records the two splits done and the remaining backlog.
- **Verification:** `apps/web` `astro check` (0 errors), `apps/backend` and `apps/admin` `tsc --noEmit`
  (0 errors), `apps/mobile` `tsc --noEmit` at baseline parity.

## 2026-07-09 — Web: header logo, 5-step flow, visual polish, Features + FAQ rewrite

**Workflow:** 2 (feature update, marketing site). **Author:** Claude. **App:** `apps/web`.

- **Header logo:** `components/Header.astro` — enlarged the wordmark from `h-10` to `h-14`.
- **"How it works":** `pages/index.astro` — replaced the 4-step flow with **5 steps** (Create or join
  a challenge · Invite your players · Tick your bingo card · Cheer each other on · Climb the
  leaderboard) and widened the grid to `lg:grid-cols-5`. Heading now "Five simple steps…".
- **Visual polish & readability:** added a `shadow-card-lg` token (`tailwind.config.mjs`) and a
  reusable `.card` component class with a hover-lift (`styles/global.css`); applied it to the
  How-it-works, Features, and blog cards (removed duplicated class strings). Added
  `scroll-padding-top: 5rem` so the sticky header no longer overlaps anchored section headings.
  Relaxed body-copy line-height across hero/cards/FAQ; softened the FAQ toggle into a rounded chip.
- **Features section:** rewrote the 6 cards to a benefit-led set (Choose a focus · Make it yours ·
  Easy to build your board · Small wins every week · Social motivation · Progress you can see) under
  the heading "Built to help you stick to your health goals"; checkmark badges now render white.
- **FAQ rewrite:** `data/faqs.ts` — expanded to a comprehensive 14-question set covering Host/Player
  roles, Free/Premium/Pro tiers, badges, weight-loss privacy, themes, and challenge lifecycle.
  Changed `Faq.a` from `string` to `string[]` (paragraph array); renderers in `pages/faq.astro` and
  the `pages/index.astro` teaser now map to `<p>` stacks, and both FAQ JSON-LD blocks join paragraphs
  with `\n\n`. The three previously-unconfirmed answers (change a challenge after it starts / remove a
  Player / what happens when a challenge ends) were **confirmed against backend source** and rewritten
  with definitive copy — editable fields from `schemas/challenge.schema.ts` `updateChallengeSchema`
  (theme/category is **not** editable; title, duration, card size, start day, organizer-participation,
  plan upgrade are), organizer-only participant removal (`participant.route.ts` DELETE → hard delete,
  drops off the JOINED-only leaderboard with their points), and the end-of-challenge celebratory chat
  message (`jobs/advanceToNextWeek.ts` → `jobs/notification.ts` `sendChallengeCompletionMessage`).
- **Feature-card icons:** added `src/assets/features/check-{coral,navy,green}.png` (renamed from the
  supplied `icon 8/9/10@4x.png`), imported into `index.astro` and rendered via Astro `<Image>` for the
  Choose a focus / Easy to build your board / Small wins every week cards. The remaining three cards
  (sky, violet, gold) keep the CSS `✓` badge until icons are supplied (`f.icon: null`).
- **Privacy Policy:** replaced the `privacy.astro` `[DRAFT — pending legal review]` placeholder with
  the full published policy — 19 numbered sections (who we are + ABN 80 144 675 909, data collected,
  weight-loss privacy, usage, what other Players see, payments, sharing, security, account deletion,
  children, complaints, etc.), effective 9 July 2026. Contact links use `SITE.supportEmail`; follows
  the existing `prose` legal-page pattern. `terms.astro` remains a draft.
- **Community Guidelines:** new page `pages/community-guidelines.astro` (11 numbered sections,
  effective 9 July 2026) following the same `prose` legal-page pattern. Added to `FOOTER_LINKS`
  ("Company" column) and linked from the Privacy Policy §8 content-moderation clause. New route
  `/community-guidelines` is auto-included in the sitemap.
- **Why It Works page:** new page `pages/why-it-works.astro` presenting **The BINGO Method™** — a
  local `bingoMethod` array of 5 rows (Belonging, Incentives, Novelty, Goals, Ownership), each with a
  letter, "the brain loves to…" line, body, paired `bg`/`text` colours (white on the dark rows, navy
  on the light mint "O" row) and an emoji — plus intro, closing callout, and a `<StoreButtons>` CTA.
  Added **"Why it works"** to `NAV_LINKS` (after "How it works") and a matching homepage teaser
  section on `index.astro` (between How it works and Features) with a "Discover why it works" CTA.
  New route `/why-it-works` is auto-included in the sitemap.
- **Docs:** updated `docs/features/marketing-website.md` (routes table → 5 steps; FAQ data-model note
  → `string[]`; feature-icon assets + pending sky/violet/gold icons; legal-pages status — Privacy
  published, Terms still draft).
- **Verify:** `apps/web` `npm run build` + `npm run check` both clean (0 errors); new content
  confirmed served on `/` and `/faq` via the dev server.

## 2026-07-01 — Fix: `verifyCode` validates the code before mutating the account (security)

**Workflow:** 2 (bug fix). **Author:** Claude. **Resolves:** `known-issues.md` #10.

- **`apps/backend/src/controllers/auth.controller.ts` → `verifyCode`:** moved the `if (!isVerified)`
  guard to run **immediately after the user lookup and before any account mutation or token issue**.
  Previously the controller activated the account (or bcrypt-reset the password for `PASSWORD_RESET`)
  and built the response **before** enforcing the code check, so an **invalid/expired code still
  activated the account or reset the password** for a known email — it only returned "Invalid code"
  afterwards. Now an invalid/expired code returns `400 "Invalid code"` and makes **no** change. The
  valid-code path is unchanged (activate / password-reset, then `{ token, refreshToken, user }`).
  Pure reordering — no new imports, signature, route, or schema change.
- **Docs:** rewrote the `verifyCode` bullet in `docs/features/user-auth.md` and removed its ⚠ known-risk
  callout; marked `known-issues.md` #10 **RESOLVED**.
- **Verify:** `apps/backend` `npx tsc --noEmit` stays clean; no backend test suite exists.

## 2026-07-01 — Docs: optimize `CLAUDE.md` entry point

**Workflow:** 3 (doc maintenance). **Author:** Claude.

- Reviewed `CLAUDE.md` as the AI entry point. Verdict: sufficient; optimized for signal + context cost
  (it's read every session).
- **De-duplicated** the "Update documents" step, which was triplicated across the three workflows and
  overlapped the Document Maintenance Rules. Workflows 1 & 2 now reference the Maintenance Rules for the
  common tail (changelog / Document Map / README) and keep only their workflow-specific docs (W3 was
  already in the consolidated form). No rule was removed — the common expectations remain, stated once.
- **Filled one real entry-point gap:** added a compact "Verify a change" line to Monorepo Orientation
  (per-app typecheck commands, incl. the gotchas that **admin has no `check` script** and **mobile is
  separate**).

## 2026-07-01 — Docs: WIP lifecycle rule + delete completed WIP

**Workflow:** 3 (doc maintenance). **Author:** Claude.

- Deleted `docs/wip/module-docs-file-level-expansion.md` — its task (file-level module docs) is
  complete and its outcomes are captured in the module docs + changelog. `docs/wip/` is now empty.
- Codified the rule in `CLAUDE.md`: `docs/wip/*.md` are **transient** and must be **deleted once their
  task is complete** — added to Document Maintenance Rules, the end-of-session checklist, the "run out
  of context" note, and the Document Map row. (Explicit exception to "do not delete documents," which
  now reads "do not delete **canonical** documents.")

## 2026-07-01 — Docs: exhaustive data model + resolve remaining markers

**Workflow:** 3 (doc↔code sync). **Author:** Claude.

- **`data-model.md`:** read **all 13 model files** and rewrote it with full **per-column schemas**
  (type, nullability, default, FK + cascade, indexes) for every table + the `BingoCardChallengeCategory`
  join table, plus a "notable modeling quirks" section (int `card_size`, `BingoCard` array + M2M
  duplication, no `measures.loss` column, nullable `messages.sent_by`, `promos.expiration_date`
  quirk, nullable `participants.user_id`). Removed all `[verify]` markers.
- **Resolved stale/verifiable markers** across docs by reading the code:
  `testing.md` (only test is mobile's scaffold `App.test.tsx`; backend has none),
  `chat.md` (mobile `writeMessageNotification` is dead code),
  `challenge-payments.md` (activation has **no idempotency guard** — duplicate ACTIVE re-posts the
  weigh-in message), `backend.md` (documented the `@toolbox-sdk/core` admin-chat toolbox role).
- Logged the minor verified bugs as `known-issues.md` #11. Remaining `[UNKNOWN]` markers
  (deployment topology, `Procfile` target) are genuinely operator-only and left as honest markers.

## 2026-07-01 — Docs: sync audit — complete `api.md`, fix `data-model.md`

**Workflow:** 3 (doc↔code sync). **Author:** Claude.

- Audited docs against code. **`api.md`:** replaced the `[UNKNOWN]` route sections with the **full,
  verified endpoint map** (every `/api/*` method + path + auth + controller, incl. all
  `challenge.route/` sub-routers and the admin sub-router) — read every route file + `routes/index.ts`;
  confirmed the Bearer scheme + response envelope.
- **`data-model.md`:** corrected a wrong claim — **all model ids are `UUID` (`UUIDV4`)**, not "integer
  auto-increment" (verified `User.id` = `DataTypes.UUID`; domain `*Attributes` type `id: string`).
  Filled the full `ChallengeStatus` enum, noted the `User (email, role)` unique index and bcrypt
  password hooks, and confirmed **all associations match `models/index.ts`**.
- Verified `README.md` + `testing.md` are current (no change). Document Map unchanged (wildcards cover
  `features/*` + `wip/*`).

## 2026-07-01 — Docs: author `features/{user-auth,leaderboard,create-challenge}.md`

**Workflow:** 1 (feature docs, docs-only). **Author:** Claude.

- `docs/features/user-auth.md` — email/password + Google + Apple sign-in, JWT access/refresh, the
  6-digit verification-code flow, token config, client state. **Surfaced a security bug:** the
  `verifyCode` controller mutates the account (activate / password reset) **before** enforcing the
  `isVerified` check, so an invalid/expired code still activates/resets → logged as `known-issues.md`
  #10 (Workflow-2 fix, deferred).
- `docs/features/leaderboard.md` — points vs weight axes, challenge-wide vs weekly (top-3) scopes,
  tie-break rules, the weight %-loss computation, `buildTopRanking`, client hook; noted the hardcoded
  weight-loss category UUID and a weekly-loss sign quirk.
- `docs/features/create-challenge.md` — the organizer wizard (`create.store` state + 5 steps) and the
  `POST /api/challenge` create flow (plan gate, status derivation, board build, invites), cross-linked
  to challenge-payments + bingo-board.
- Updated `known-issues.md` #9 → 7 feature docs now cover the main surfaces. Document Map unchanged.

## 2026-07-01 — Docs: author `features/chat.md` + `features/bingo-board.md`

**Workflow:** 1 (feature docs, docs-only). **Author:** Claude.

- `docs/features/chat.md` — documents the **dual-channel** chat design (Postgres/REST for content,
  Firebase RTDB stub as a change-signal, FCM for push), send/read flows with S3 image presigning,
  realtime refresh + unread-count logic (`lastSeen.store`), edge cases, implementation files.
- `docs/features/bingo-board.md` — the board/gameplay data model (`BingoTask.card_ids` ⟷
  `Progress.current_progress`, cell-status encoding), organizer setup, participant mark/check/complete
  flow, the weekly `pointCalculator` scoring summary, board status lifecycle, edge cases, files.
- Updated `known-issues.md` #9 (4 of ~8 feature docs now exist; remaining: leaderboard, user-auth,
  create-challenge). Document Map unchanged (`docs/features/*.md` is a wildcard).

## 2026-07-01 — Docs: author `features/marketing-website.md`

**Workflow:** 1 (feature doc, docs-only). **Author:** Claude.

- Created `docs/features/marketing-website.md` — the feature spec for `apps/web`: pages/routes,
  content & copy rules (numbered §2 so the `data/faqs.ts` "§2" reference resolves), SEO/JSON-LD per
  page, layout/components, store-link/CTA analytics, edge cases, implementation files, and pre-launch
  placeholders. Fills the reference in `apps/web/src/config/site.ts` + `data/faqs.ts`.
- Resolved `known-issues.md` #9 (doc now exists; narrowed to the remaining feature-doc gap) and
  updated the pointer note in `docs/modules/web.md`. Document Map unchanged (`docs/features/*.md` is a
  wildcard entry).

## 2026-07-01 — Docs: expand all module docs to file-level depth

**Workflow:** 3 (doc sync / Documentation Depth). **Author:** Claude.

- Expanded **all five** `docs/modules/*.md` to CLAUDE.md's file-level "Documentation Depth" standard
  (per source file: imports, variables, functions, code logic):
  - `packages.md` — per-file tables for `@healthbingo/domain` (17 modules) + `@healthbingo/utils`.
  - `web.md` — full rewrite: config/data, layout, components, pages (JSON-LD, getStaticPaths).
  - `admin.md` — apiClient (401-refresh logic), 7 services, 5 stores, hooks, types + domain-drift note.
  - `backend.md` — full rewrite: per-file controller/service/job/middleware/util tables + data-access
    layer; captured createChallenge + pointCalculator logic; flagged hardcoded category UUID /
    hardcoded point values / stray console.log.
  - `mobile.md` — navigation, screens (by flow), 16 services, 10 stores, hooks, utils, components;
    native-config/Metro/sound prose preserved.
- Surfaced a doc gap: `docs/features/marketing-website.md` is referenced by `apps/web` code but
  doesn't exist → logged as `known-issues.md` #9.
- Progress tracker: `docs/wip/module-docs-file-level-expansion.md` (now complete).

## 2026-07-01 — Refactor: project-structure review + safe low-risk cleanups

**Workflow:** 3 (Refactoring — doc sync + small verified code refactors). **Author:** Claude.

- Full structure audit of all four apps + `packages/*` + `docs/` (three exploration agents). Headline:
  the codebase is well-structured; the real issues are oversized files, a few doc-to-code gaps, and a
  little near-duplication. Several agent claims were **verified false** and NOT acted on:
  `mobile/src/utils/parse-json.ts` (`parseJsonSafe`) is used everywhere; neither `DurationSelector`
  is dead; `admin` `AdminChat.tsx` is an intentional `ComingSoon`-gated feature; the `iap` service is
  already documented in `modules/mobile.md`. Security items (committed Firebase key, hardcoded keys,
  `/api/test/*`) remain tracked in `known-issues.md` #4/#6 — out of scope for a structure refactor.
- **Code (behavior-preserving):**
  - Renamed backend middleware `requireUserole` → `requireUserRole` (typo) in
    `middleware/permissionHandler.ts` and its 7 route callers. `tsc --noEmit` clean; no stale refs.
  - Extracted the three inline date formatters from `admin` `pages/Revenue.tsx` into new
    `apps/admin/src/utils/revenueFormatters.ts` (`formatDate`/`formatWeeklyDate`/`formatMonthlyDate`);
    `formatDate` now takes an explicit `includeYear=false` (runtime behavior identical — it was only
    ever called in daily/range branches, never monthly). Admin `tsc --noEmit` clean.
- **Docs:** `conventions.md` — noted vendored shadcn `ui/*` files are file-size-budget exempt.
  `known-issues.md` — added #7 (file-size budget violations catalogue as tracked debt) and #8
  (deferred `DurationSelector` de-dup, with rationale: diverged contracts + visual designs, mobile
  not visually verifiable here).
- **Deferred (optional follow-up):** behavior-preserving splits of the worst oversized files, one at a
  time; the `DurationSelector` consolidation (needs a `variant` prop + native visual verification).

## 2026-06-30 — Fix: Metro cannot resolve `@healthbingo/domain` / `@healthbingo/utils`

**Workflow:** 2 (Bug fix — Metro/monorepo config). **Author:** Claude.

- Metro bundling failed with `Unable to resolve module @healthbingo/domain` (from
  `apps/mobile/src/constants/config.ts`). After the types→domain refactor, mobile began importing the
  built shared packages at runtime (`@healthbingo/domain` in `constants/config.ts` + `constants/awards.ts`,
  `@healthbingo/utils` in `utils/date.utils.ts`). They are symlinked into mobile's `node_modules` but
  their source lives in `packages/*`, outside Metro's default watch root, so Metro refused to bundle them.
- **Fix:** `apps/mobile/metro.config.js` now adds `packages/domain` and `packages/utils` to
  `watchFolders` and pins `resolver.nodeModulesPaths` to mobile's `node_modules`. Both packages are
  dependency-free with no nested `node_modules` (no Haste collision).
- Verified with `npx react-native bundle --platform android --reset-cache` → "Done writing bundle output".
  Note: a dev server already running on 8081 must be restarted with `--reset-cache` to pick up the change.
- Updated `docs/modules/mobile.md` (new "Metro config" section).

## 2026-06-30 — Fix: Android build fails on `react-native-iap` flavor ambiguity

**Workflow:** 2 (Bug fix — native build config). **Author:** Claude.

- `npm run mobile:android` failed at dependency resolution: Gradle could not choose between the
  `amazonDebugApiElements` and `playDebugApiElements` variants of `:react-native-iap` (v12.16.4),
  because the library declares a `store` flavor dimension (`amazon` / `play`) and the app module
  declares no flavors of its own.
- **Fix:** added `missingDimensionStrategy 'store', 'play'` to `defaultConfig` in
  `apps/mobile/android/app/build.gradle` (one line) — selects the Google Play variant for all build
  types. This is the library's documented requirement; `play` matches the existing
  `com.google.gms.google-services` setup.
- Verified with `./gradlew :app:assembleDebug` → `BUILD SUCCESSFUL` (an initial run hit a transient
  parallel CMake / `mergeExtDexDebug` MD5 error on Windows that cleared on rerun; unrelated to the fix).
- Updated `docs/modules/mobile.md` (Native config) to document the flavor-selection requirement.

## 2026-06-28 — Refactor: rename `@healthbingo/types` → `@healthbingo/domain` + consolidate domain constants

**Workflow:** 3 (Refactoring — naming + duplication removal + doc sync), with a Workflow-2 touch on
the payments constants. **Author:** Claude.

- **Renamed** the shared package `@healthbingo/types` → `@healthbingo/domain` (folder
  `packages/types` → `packages/domain` via `git mv`; package `name` + description updated). Rationale:
  the package ships runtime enums and `const` maps, so it is a domain-model package, not a type-only
  one — the old name misrepresented it. See ADR `docs/decisions/0002-rename-types-to-domain.md`.
- Updated every consumer of the old name: `apps/{admin,web,backend}/package.json` (`"*"` deps),
  `apps/mobile/package.json` (`file:../../packages/domain`), backend `src/interfaces/index.ts` and
  `src/constants/awards.ts`. Ran root `npm install` + `npm run mobile:install` to relink (each:
  "added 1 package, removed 1").
- **Consolidated shared domain constants** into the package (they were the gap left when only the
  award constants had been consolidated):
  - New `packages/domain/src/plan.ts` — `PaymentPlans` + `PaymentPlan` interface, and the canonical
    Apple IAP product-ID defaults (`APPLE_PRODUCT_IDS` keyed by `CategoryPlan`,
    `APPLE_UPGRADE_PRODUCT_ID`). Added to the barrel `index.ts`. Package stays dependency-free.
  - Backend `constants/plan.ts` is now a shim: re-exports `PaymentPlans` and rebuilds the product IDs
    by layering `APPLE_IAP_*_ID` env overrides on the package defaults — **behaviour unchanged**.
  - Mobile `constants/config.ts` now sources the Apple IDs from the package (was duplicating the
    literal strings); export names/shapes for consumers are unchanged.
  - Mobile `constants/awards.ts` now derives `AWARDS` from the package award maps (keeping only the
    mobile-only `icon`/`color`), removing the re-declared names/points/descriptions.
- **Verification:** `tsc --noEmit` passes for backend, admin, the package, and `astro check` for web;
  mobile typecheck shows only the 7 pre-existing app-level errors (known-issues #1) in untouched
  files. Turbo's native binary crashes (illegal instruction) in this environment, so checks were run
  per-app via the local `tsc`/`astro` binaries instead.
- **Docs synced:** `modules/packages.md` (rename + domain-constant criteria + `plan.ts`),
  `architecture.md`, `modules/backend.md` (constants/ row), `modules/mobile.md`, `api.md`
  (`/plans` source), `features/challenge-payments.md` (plan/product-ID source), `known-issues.md` #2,
  `README.md`, `CLAUDE.md` orientation tree, and new ADR `0002`.

## 2026-06-28 — Refactor: normalize `@healthbingo/types` file naming + cleanup

**Workflow:** 3 (Refactoring — naming consistency, dead-comment removal, doc sync). **Author:** Claude.

- Renamed all 15 `packages/types/src/*.interface.ts` modules to drop the `.interface` suffix
  (`bingoCard.ts`, `challenge.ts`, `user.ts`, …) via `git mv`, so every file matches the existing
  `awards.ts` and the name accurately reflects that these modules export enums + `const` maps, not
  just interfaces. Updated `index.ts` (barrel) and the two intra-package imports
  (`participant.ts` → `./challenge`, `common.ts` → `./user`). No exported identifier changed.
- `common.ts`: removed a stray empty `//` line, condensed the multi-line `AuthRequest` locator note
  to a single line, and switched double-quotes to single-quotes (matching the rest of the package).
- `bingoTask.ts`: removed the inline `// Array of UUID strings` comment (CLAUDE.md bans inline
  explanatory comments; `card_ids: string[]` is self-describing and UUID-as-`string` is the uniform
  convention for every id field in the package).
- Confirmed no consumer imports deep paths (`@healthbingo/types/...`), so apps were untouched.
- Updated `docs/modules/packages.md` (new "File naming" note). Verified: `types` clean rebuild
  (no `.interface` leftovers in `dist/`), and `tsc --noEmit` passes for types, backend, admin, web.

## 2026-06-28 — Refactor: collapse backend `interfaces/` to a single barrel

**Workflow:** 3 (Refactoring — remove duplication, sync docs). **Author:** Claude.

- Removed the 14 pure re-export shim files (`src/interfaces/*.interface.ts`, each only
  `export * from '@healthbingo/types'`) and folded the backend-only `AuthRequest` from
  `common.interface.ts` into `src/interfaces/index.ts`. The `interfaces/` directory is now a
  single `index.ts` barrel: `export * from '@healthbingo/types'` plus the `AuthRequest` definition.
- Repointed all ~19 importers that referenced specific shim paths (`../interfaces/<name>.interface`)
  to the barrel `../interfaces`, merging split import statements where a file imported from both.
  No type identifiers changed — every name still resolves through `@healthbingo/types`.
- Updated `docs/modules/backend.md` and `docs/modules/packages.md` (which described the now-removed
  per-name shims) and the locator comment in `packages/types/src/common.interface.ts`.
- Verified: `tsc --noEmit` passes. The 3 pre-existing `no-unused-vars` lint errors in
  `auth.controller.ts` are unrelated to imports and left untouched (out of scope).

## 2026-06-28 — Fix `npm run dev`: restore Turbo workspace resolution + dev log visibility

**Workflow:** 2 (Bug fix — dev tooling). **Author:** Claude.

- `package.json`: added `"packageManager": "npm@11.8.0"`. Turbo 2.x refused to resolve the
  workspace graph without it (`Could not resolve workspaces. Missing packageManager field`), so
  `npm run dev` aborted before scoping any package.
- `turbo.json`: added `"ui": "tui"` so persistent `dev` tasks render Turbo's interactive
  dashboard (per-task running/errored status + scrollable per-app log panes), instead of the terse
  `cache bypass, force executing <hash>` stream that hid each app's ports, `console.log` output, and
  startup crashes.
- Verified: all three dev servers start individually — backend `:3000`, admin `:8080`, web `:4321`.

## 2026-06-27 — Sync from `bingo`: Apple IAP + Sign in with Apple

**Workflow:** 2 (Feature update — code sync from the upstream `bingo` repos). **Author:** Claude.

Diff-driven sync (current `bingo` vs current `healthbingo`) so the monorepo adaptations
(`@healthbingo/*` shims/wiring, removed cruft) were preserved. The shared domain types were
**unchanged** by the upstream commits (verified: `awards` identical; `common`/`progress` differ only
by the prior package adaptation), so no `@healthbingo/types` change was needed.

### Backend (synced + verified `tsc --noEmit` passes)
- New: `services/appleIap.service.ts` (App Store receipt verification, prod→sandbox `21007`
  fallback) and `services/challengeActivation.service.ts` (`activateChallengeAfterPayment`, shared
  by the Stripe webhook and Apple IAP).
- Updated: `controllers/payment.controller.ts` (+`verifyApplePayment`), `routes/payment.route.ts`
  (+`POST /api/payment/apple/verify`), `schemas/payment.schema.ts` (+`verifyApplePaymentSchema`),
  `services/appleAuth.service.ts` (multi-audience iOS/Android), `constants/plan.ts`.
- `apps/backend/.env.example`: added `APPLE_CLIENT_ID`, `APPLE_SERVICE_ID`, `APPLE_IAP_SHARED_SECRET`,
  `APPLE_IAP_{PREMIUM,PRO,UPGRADE}_ID`.

### Mobile (synced; `tsc --noEmit` matches bingo exactly — 0 new errors)
- New: `services/iap.service.ts` (`react-native-iap`), `utils/appleAuth.ts`.
- Updated: `components/auth/AppleSignInButton.tsx`, `components/play-challenge/UpgradeToProModal.tsx`,
  `constants/config.ts` (API base → production), `screens/auth/{SignIn,SignUp}.tsx`,
  `screens/create-challenge/PayChallenge.tsx`, `services/{index,payment}.ts`, `utils/index.ts`.
- `package.json`: +`react-native-iap@^12.16.2`, `react-native-sound` `0.13.0`→`0.11.2` (kept the
  `@healthbingo/*` `file:` deps). Ran `npm run mobile:install`.
- Native: `App.tsx`, `android/{app/build.gradle,gradle.properties}`, `ios/{Podfile,project.pbxproj,
  HealthBingo.entitlements}` — **New Architecture disabled**, Apple Sign In + IAP entitlements.

### Not synced (intentional)
- `apps/mobile/src/utils/date.utils.ts` (upstream pure helpers unchanged; kept the
  `@healthbingo/utils` re-export). Cruft (`.cursor`, `.vscode`, `CLAUDE.md`, `package-lock.json`).
- Per-app versions left at healthbingo's `1.2.0` (ahead of bingo) — not downgraded.

### Docs synced
- New `docs/features/challenge-payments.md`; updated `api.md` (full `/api/payment` route table),
  `modules/backend.md` (+appleIap/challengeActivation), `modules/mobile.md` (iap service,
  `react-native-iap`, New Architecture disabled, entitlements).

## 2026-06-27 — Doc-sync pass (drift fixes) + CLAUDE.md workflow/standards update

**Workflow:** 3 (Refactoring — document sync). **Author:** Claude.

### CLAUDE.md
- Removed **Workflow 4 — QA**; the framework is now **three workflows**. Updated Session Discipline
  and the `docs/features/*.md` Document Map row to match.
- Added **Code Quality Standards** (UI ≤300 / logic ≤200 line budgets with an irreducible-content
  override; no-duplication rule; comments: none inline, single-line only when unavoidable) and
  **Documentation Depth** (per-file imports/variables/functions/logic, emphasizing logic).

### Drift fixed (docs synced to code; verified against source)
- `modules/backend.md`: corrected the **jobs** list — five modules (`pointCalculator`,
  `advanceToNextWeek`, `expireElapsedChallenges`, `moveFinishingChallenges`, `notification`) run
  daily via `startJobScheduler()` (cron `0 0 * * *`, `Australia/Sydney`); only three have
  `POST /api/test/*` triggers (was "each"). Fixed the `config/` row (Firebase admin service-account
  JSON, not env-loading).
- `architecture.md`: expanded the scheduled-jobs data-flow step to match the five jobs.
- `conventions.md`: corrected the backend **Env** note — `dotenv` in `index.ts`, template at
  `.env.example`, `src/config/` holds the Firebase service-account JSON.
- `testing.md`: removed the dangling **Workflow 4** reference.
- `known-issues.md`: #1 updated (root install done, workspace checks pass per changelog; mobile
  still pending). #6 added the backend Firebase **admin service-account key** — present in
  `src/config/` and **not gitignored**.
- `README.md`: env setup now points to `apps/backend/.env.example`; Status reflects installed +
  typechecked workspace apps (mobile still separate/unverified).

### Not changed (out of scope for a drift pass)
- Per-endpoint API contracts and per-column schema detail remain `[UNKNOWN]`; deeper per-file
  documentation to the new Documentation Depth standard was deferred.

## 2026-06-19 — Populate `packages/*` with real shared code (supersedes "apps-only")

**Workflow:** 3 (Refactoring). **Author:** Claude.

> Reverses the "apps-only / no packages" decision from the entry below. An *empty* `packages/`
> was the real problem; `packages/*` is reinstated and populated with working shared code.

### New packages (`packages/*`) — see `docs/modules/packages.md`
- **`@healthbingo/types`** — domain types, enums (`ChallengeStatus`, `Role`, …), and award
  constants. Seeded from the backend's former `src/interfaces/*` + `constants/awards.ts`. Built
  package (has runtime enums). Backend keeps **re-export shims** at the old `interfaces/` and
  `constants/awards.ts` paths, so its ~63 importers were untouched. The Express-coupled
  `AuthRequest` deliberately stayed in the backend. Consumed by all four apps.
- **`@healthbingo/tsconfig`** — `base`/`node`/`react` presets mirroring each app's prior options
  (behavior-neutral). Backend and admin now extend them.
- **`@healthbingo/eslint-config`** — `./node` (ESLint 8 legacy) for backend, `./react` (ESLint 9
  flat) for admin. Also fixed a latent bad extends ref (`@typescript-eslint/recommended` →
  `plugin:@typescript-eslint/recommended`).
- **`@healthbingo/utils`** — pure currency/number/percent + day/countdown helpers. Built package.
  Mobile's `date.utils.ts` now re-exports the pure helpers from it.

### Wiring
- Root `workspaces` re-adds `packages/*`. Added `@healthbingo/*` deps to backend/admin/web; mobile
  (workspace-excluded) uses `file:` deps; built packages have a `prepare` build so `file:` installs
  produce `dist`.
- Fixed `apps/web/tsconfig.json` to extend `astro/tsconfigs/strict` (package ref) instead of the
  hardcoded `./node_modules/...` path, which broke under workspace hoisting.

### Verification (ran `npm install` + checks)
- ✅ Backend `tsc --noEmit` passes (types shims + tsconfig preset resolve).
- ✅ Web `astro check`: 0 errors/0 warnings.
- ✅ Admin `tsc -b` passes; admin `eslint` (flat config from package) resolves and runs.
- ✅ Backend `eslint` (legacy config from package) resolves and runs.
- ℹ️ Backend lint (49) and admin lint (22) report **pre-existing** code-style debt (indent,
  no-explicit-any, prefer-const) — same rules as before; not introduced by this change. Tracked as
  app-level cleanup, out of scope for the monorepo refactor.
- ⚠️ Mobile not built/verified here (separate `npm run mobile:install` + RN toolchain required).

### Docs synced
- `CLAUDE.md`, `architecture.md`, `known-issues.md` (#2/#3), ADR `0001`, `modules/mobile.md`,
  `README.md`, and new `docs/modules/packages.md`.

## 2026-06-19 — Refactor: clean up monorepo structure (apps-only)

**Workflow:** 3 (Refactoring). **Author:** Claude.

### Structure
- **Removed the `packages/` layer entirely.** Project scope is apps-only; `packages/.gitkeep`
  deleted and `packages/*` dropped from the root `workspaces` array. ADR 0001 revised accordingly.

### Cruft removed across apps
- `.cursor/` (admin, backend, mobile) and per-app `.vscode/` (backend, mobile).
- `apps/mobile/android/app/.cxx/` — **447 MB** of leaked native build cache.
- `apps/web/.astro/` (generated cache) and `apps/mobile/android/.kotlin/` (build artifact).
- `.DS_Store` files; empty `apps/mobile/.../res/xml`.

### Mobile fixes
- Removed invalid `android/.../res/raw/` **subdirectories** (`Task Complete/`, `Just joined
  'Let's Go'/`, etc.). Android `res/raw` forbids subfolders and spaces in names; these accidental
  copies of `src/assets/sounds/` would break `aapt`. The valid flat lowercase files remain.
- Relocated `apps/mobile/scripts/setup-android-sounds.md` (a doc misplaced in a scripts folder)
  into `docs/modules/mobile.md` as a "Sound assets (Android)" section; removed the now-empty
  `apps/mobile/scripts/`.

### Backend
- Added `apps/backend/.env.example` (template derived from the real, gitignored `.env`). Resolves
  known-issue #1's env-template gap. The real `.env` stays local and gitignored.

### Hardening
- `.gitignore`: added `.cursor/`, `apps/mobile/android/app/.cxx/`, `apps/mobile/android/.kotlin/`.

### Kept (verified NOT cruft)
- `apps/mobile/.bundle/config` (RN template Ruby bundler config), `apps/mobile/.npmrc`
  (`legacy-peer-deps=true`), `apps/mobile/.watchmanconfig`, `apps/backend/.sequelizerc`,
  per-app `README.md`, font/asset placeholder READMEs, and web blog content `.md` files.

### Docs synced
- `CLAUDE.md`, `architecture.md`, `known-issues.md` (#2/#3 reframed as accepted; #5/#6 updated),
  ADR `0001`, `modules/mobile.md`.

---

## 2026-06-19 — Monorepo port from `bingo`

**Workflow:** New structure (monorepo migration). **Author:** Claude.

### What changed
- Ported the four `bingo` apps into a single npm-workspaces + Turborepo monorepo:
  - `bingo-backend-app`  → `apps/backend` (`@healthbingo/backend`)
  - `health-bingo-admin` → `apps/admin` (`@healthbingo/admin`)
  - `healthbingo-web`    → `apps/web` (`@healthbingo/web`)
  - `bingo-mobile-app`   → `apps/mobile` (`HealthBingo`, **workspace-excluded**)
- Code only was ported (no `node_modules`, `dist`/build artifacts, `.git`, `docs/`, or stale
  boilerplate markdown). Mobile native build dirs (`android/build`, `ios/Pods`, `.gradle`) excluded;
  native source (`android/`, `ios/`) kept.
- Added root config: `package.json` (workspaces + Turbo + `mobile:*` scripts), `turbo.json`,
  `.gitignore`, `.nvmrc` (Node 20.16.0), `packages/.gitkeep`.
- Scoped workspace package names to `@healthbingo/*` (mobile name unchanged).
- Initialized fresh git history (`main`). No commit made.
- Rewrote `CLAUDE.md` for this project (removed the inherited job-platform/`documents/JOB_SYSTEM.md`
  boilerplate; added monorepo orientation; kept the four-workflow framework).
- Authored a fresh `docs/` set from the ported code: `architecture.md`, `conventions.md`,
  `data-model.md`, `api.md`, `modules/{backend,admin,web,mobile}.md`, `testing.md`,
  `known-issues.md`, this changelog, and ADR `decisions/0001-monorepo-structure.md`. Added `README.md`.

### Not done / verified
- **Dependencies not installed and build not verified** — see `docs/known-issues.md` #1.
- New docs are thinner than the originals on per-endpoint/per-column detail; `[UNKNOWN]` markers
  flag what still needs verification (`api.md`, `data-model.md`).

### Decisions
- See ADR `docs/decisions/0001-monorepo-structure.md` (npm workspaces + Turbo, mobile excluded,
  fresh git, code-only port).
