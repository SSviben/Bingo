# Deployment & CI/CD

How the four apps are validated and shipped across the three environments.

## Environments


| Env            | Purpose                             | Git branch | Deploys automatically?             |
| -------------- | ----------------------------------- | ---------- | ---------------------------------- |
| **dev**        | Development; identical to local.    | `dev`      | No — local only, no hosted target. |
| **stage**      | Testers (QA, internal, TestFlight). | `main`     | Yes — on merge to `main`.          |
| **production** | Real users.                         | `prod`     | Yes — on merge to `prod`.          |

"Deploys automatically" covers **backend / web / admin only**. `apps/mobile` never ships on a push —
store releases are always triggered by hand (see *Mobile releases* below).


Flow of change: develop on `dev` → merge to `main` (ships **stage**) → merge to `prod` (ships **production**).

## App → hosting map


| App            | Host                    | stage target               | production target           | Deploy trigger                                         |
| -------------- | ----------------------- | -------------------------- | --------------------------- | ------------------------------------------------------ |
| `apps/backend` | Heroku                  | Heroku app (stage)         | Heroku app (prod)           | Heroku GitHub integration, auto-deploy on branch push  |
| `apps/web`     | Cloudflare Pages        | Pages project (stage)      | Pages project (prod)        | Cloudflare Git integration, auto-deploy on branch push |
| `apps/admin`   | Cloudflare Pages        | Pages project (stage)      | Pages project (prod)        | Cloudflare Git integration, auto-deploy on branch push |
| `apps/mobile`  | Google Play / App Store | Play internal + TestFlight | Play production + App Store | GitHub Actions → Fastlane — **manual dispatch only**   |


> ⚠️ **Heroku's auto-deploy is gated on GitHub checks, so any check that lands on `main`'s HEAD can
> block the backend from deploying to stage.** `backend-stage` has *Automatic deploys from `main`*
> enabled with **"Wait for GitHub checks to pass before deploy"** ticked, and Heroku waits on **every**
> check run on that commit — the integration offers a single global toggle, **not** per-workflow
> selection. Two consequences worth holding onto:
>
> - **`pull_request` checks attach to the PR's *head* SHA.** The promotion PR is `head=main →
>   base=prod`, so its checks land on `main`'s HEAD — the exact commit `backend-stage` deploys. This is
>   why `mobile.yml` is scoped to `branches: [dev, main]`: it keeps mobile validation on the PRs that
>   introduce mobile code while guaranteeing no mobile check can ever sit on `main`'s HEAD. A
>   `dev → main` PR is safe by construction (its head is `dev`'s HEAD). **Do not add `prod` to that
>   list, and do not give `mobile.yml` a `push` trigger.**
> - **A blocked deploy leaves no failed release in Heroku's activity feed.** Nothing signals that stage
>   has stopped tracking `main` — the absence of a release is the only symptom. This stalled stage for
>   8 days (2026-07-27 → 2026-08-04) before anyone noticed. There is still **no automated drift
>   detection** (`docs/known-issues.md` #12a), so confirm a release fires
>   (`heroku releases -a backend-stage -n 5` — GitHub deploys are labelled `Deploy <short-sha>`) after
>   any merge to `main` that you care about reaching stage.

**Topology decision:** separate targets per env (isolated stage and production). See
`docs/decisions/0003-cicd-and-deployment.md`.

**Division of responsibility:** for backend/web/admin, the actual deploy is driven by the host's
**native Git integration** (configured in each provider's dashboard, not in this repo). GitHub
Actions only **validates** (lint / typecheck / build) to gate merges. For mobile, GitHub Actions +
Fastlane **is** the deploy mechanism (stores have no Git integration) — but unlike the other three,
it is **never triggered by a push**; a human dispatches it and picks the store target.

**Node version:** pinned in `.node-version` (currently `24.13.1`, Node 24 LTS) with
`engines.node >= 22.9.0` on **every workspace member** (root, backend, admin, web,
`packages/domain`, `packages/utils`) plus `apps/mobile`. The pin must satisfy `packageManager`
(`npm@11.8.0` requires Node `^20.17.0 || >=22.9.0`); bumping just one of the two caused the first
Cloudflare build to fail on `EBADENGINE` (Node 20.16.0 vs npm 11.8.0), so **bump both together**.

**The two files are read by different hosts, and they do not produce the same version:**

| Consumer | Reads | Result (verified 2026-08-05) |
|---|---|---|
| Cloudflare Pages | `.node-version` / `.nvmrc` at repo root, via asdf | **exactly `24.13.1`** — log line `Detected the following tools from environment: nodejs@24.13.1` |
| Heroku | `engines.node` only — **ignores `.node-version`** | **`24.19.0`** — newest release satisfying `>=22.9.0` |
| GitHub Actions | `.node-version` via `node-version-file` | pin |
| Local | `.node-version` via asdf/nvm | pin |

So Heroku **floats forward** on Node 24 minors while everything else stays on the pin. That is
acceptable (same major, and the floor is what `npm` needs), but it means the pin is not authoritative
in production — tighten `engines.node` to `24.x` if that is ever unwanted. A Cloudflare project can
also override the pin with a **`NODE_VERSION` environment variable** in its own settings, which
silently wins over `.nvmrc` and is configured per project; check there first if one project's build
resolves a different version from its siblings.

Checking a deployed version: `heroku run -a <app> "node -v"` — the command **must be quoted**, or the
Heroku CLI parses `-v` as its own flag. Build-time evidence is `heroku releases:output -a <app>`
(there is no `builds:output`) and, on Cloudflare, Deployments → latest → build log.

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
- **Currently green:** `npm run lint` reports **0 errors** (13 backend warnings, all
`no-explicit-any`). The gate is intentionally blocking on errors, so keep it at zero.

### `.github/workflows/mobile.yml` — mobile build & release

- **Triggers:**
  - `pull_request` touching `apps/mobile/**` → `validate` job (**lint + `tsc --noEmit` + jest**) on
  `ubuntu-latest`. This is the **only** automatic mobile job; it never uploads to a store or touches
  the Mac runner. The typecheck step was added 2026-08-05 once mobile reached zero errors — mobile is
  outside the root Turbo `check` fan-out, so this job is the only thing enforcing its types.
  - `workflow_dispatch` with a required `target` input — the **only** way a store build ever runs.
  There is deliberately **no `push` trigger**: merging to `main`/`prod` ships backend/web/admin but
  never the app, so build numbers and store review slots are only consumed on purpose.

#### Mobile releases — the four dispatch targets

Exactly one platform job runs per dispatch; the other is skipped by its `if`.


| `target`             | Job runs  | Fastlane lane   | Baked env | Lands in                   |
| -------------------- | --------- | --------------- | --------- | -------------------------- |
| `ios-testflight`     | `ios`     | `ios beta`      | `stage`   | TestFlight                 |
| `android-internal`   | `android` | `android beta`  | `stage`   | Play internal testing      |
| `ios-appstore`       | `ios`     | `ios release`   | `prod`    | App Store (not submitted)  |
| `android-production` | `android` | `android release` | `prod`  | Play production            |


**From the repo root — one npm script per destination** (root `package.json`; each is a thin wrapper
over `gh workflow run`, so the [GitHub CLI](https://cli.github.com) must be installed and
`gh auth login`-ed with `workflow` scope):


| Script                                   | Wraps                                                          |
| ---------------------------------------- | -------------------------------------------------------------- |
| `npm run mobile:release:testflight`      | `gh workflow run mobile.yml --ref main -f target=ios-testflight`   |
| `npm run mobile:release:play-internal`   | `gh workflow run mobile.yml --ref main -f target=android-internal` |
| `npm run mobile:release:appstore`        | `gh workflow run mobile.yml --ref prod -f target=ios-appstore`     |
| `npm run mobile:release:play-production` | `gh workflow run mobile.yml --ref prod -f target=android-production` |


The scripts hard-code the **conventional** ref for each target (`main` for the two stage/testing
targets, `prod` for the two production ones). To release a different ref, call `gh` directly with
`--ref <branch>` and the same `-f target=…` — see the pairing note below.

`gh workflow run` prints only a queue confirmation, not a run URL; follow the run with
`gh run watch` or `gh run list --workflow=mobile.yml`.

From the GitHub UI instead: **Actions → Mobile → Run workflow** → pick the branch, pick `target`.

**`--ref` picks the code; `target` picks the config and the store — they are independent.** The lane
alone decides which `env/<env>/` files get baked in (`beta` → stage, `release` → prod), so dispatching
a production target from `main` would ship `main`'s code with prod config. Nothing enforces the
pairing; use `--ref prod` for the two production targets. The two App-Store-side uploads are
**not** auto-submitted for review (`submit_for_review: false`, `automatic_release: false`) — the
release is still promoted by hand in App Store Connect.

- **Concurrency:** keyed on ref + target (`cancel-in-progress: false`), so an iOS and an Android
dispatch on the same ref run in parallel instead of queueing behind each other, while a repeat
dispatch of the *same* target queues.
- The workflow **calls** Fastlane lanes; it does **not** define them. The Fastlane setup
(`apps/mobile/fastlane/Fastfile` + `Appfile`, signing) is authored separately. Expected lane
contract:
  - `fastlane android beta` / `fastlane android release`
  - `fastlane ios beta` / `fastlane ios release`

Each `build_and_upload` lane first runs `node ../scripts/set-env.mjs <env>` (`beta` → `stage`,
`release` → `prod`) to bake in that environment's Firebase config + backend/keys before building —
so a TestFlight/Play-internal build ships **stage** and an App-Store/Play-production build ships
**prod**, even though both share the store bundle id. See `docs/features/mobile-environments.md`.

#### Fastlane & install-order rules — do not regress these

Each rule below was a CI failure that cost a debugging cycle. They describe how the workflow and
Fastfile are deliberately built, not open issues.

- **Both native jobs run `npm ci` twice, root first.** `apps/mobile` consumes
  `@healthbingo/domain` / `@healthbingo/utils` via `file:../../packages/*`. Packing a `file:`
  dependency runs its `prepare` script (`tsc -p tsconfig.json`), which resolves `tsc` by walking **up**
  parent directories. A fresh checkout that goes straight into `apps/mobile`'s isolated `npm ci` has no
  `tsc` anywhere upward and fails `tsc: command not found` (exit 127) — deterministically, on every OS
  and runner. The root-level `npm ci` (`working-directory: .`) hoists `typescript` into the repo root's
  `node_modules/.bin` first. Keep both steps, in that order, in `android` and `ios` alike.
- **Relative paths in the Fastfile follow two different resolution rules.** Plain Ruby `File.*` calls
  resolve against `fastlane/` — fastlane sets `Dir.pwd` there when a lane runs — so they need `../` to
  reach `apps/mobile` (e.g. `../android/app/upload-keystore.jks`). Fastlane's own **actions**
  (`gradle`, `build_app`, `increment_build_number`, `match`) already resolve against the project root
  (`apps/mobile/`) internally, so their `project_dir:` / `xcodeproj:` / `workspace:` /
  `output_directory:` values must stay un-prefixed (`android`, `ios/...`). Prefixing both is the trap:
  fixing one breaks the other.
- **Android `versionCode` is computed in CI, never committed.** Play requires a strictly increasing
  `versionCode` across **every** track, not just the one being uploaded to, so a hardcoded value fails
  on all subsequent uploads. The `android` lane queries `google_play_track_version_codes` for
  `internal` **and** `production`, takes the max against the committed value, and rewrites
  `build.gradle`'s `versionCode` line in the CI checkout only — mirroring how `increment_build_number`
  edits the iOS project file. `versionName` is untouched (Play doesn't enforce uniqueness on it), so
  bumping it stays a product decision.

  A **failed** Android run therefore leaves nothing to clean up — the bump lives only in that run's
  checkout, and a re-run recomputes it from the live track codes. Never hand-edit `versionCode` to
  "recover" a failed release.
- **The `android` lane prints the built bundle's `targetSdkVersion` before uploading.** Between
  `gradle` and `upload_to_play_store` it downloads a pinned bundletool jar (`BUNDLETOOL_URL` at the top
  of the Fastfile, `curl --retry 3`, deleted in `ensure`) and runs
  `bundletool dump manifest --xpath /manifest/uses-sdk/@android:targetSdkVersion` on the AAB, so the
  log shows the value Play will read. It is diagnostic only — it does not gate the upload.
- **Play rejects an update whose `targetSdkVersion` is below its current requirement, and the error
  does not name that requirement.** Since 2026-08-31 new apps and updates must target API 36
  (https://developer.android.com/google/play/requirements/target-sdk); the bar rises every August.
  Uploads of a `targetSdkVersion 35` bundle failed at the edit commit ("Uploading all changes to
  Google Play") with `Target SDK of artifact is too low: 24` — 24 is the app's `minSdkVersion`, not
  the bundle's target (the bundletool step printed 35), so do not read that number as the built
  value. The repo now builds 36 (`docs/modules/mobile.md` § *Android SDK levels*). Whether the bump
  alone clears the error is `[UNKNOWN — needs verification]` until an internal upload succeeds; if the
  lane prints the required level and Play still refuses, look for an older bundle in an active
  release on another track (Play Console → App bundle explorer).
- **The Android job caches Gradle and warms the wrapper before Fastlane.** `gradle/actions/setup-gradle`
  (with `cache-read-only: false`, so `workflow_dispatch` runs off `dev` still populate the cache — the
  action defaults to read-only outside the default branch) caches `~/.gradle` including the wrapper
  distribution. A separate step then runs `./gradlew --version` with three attempts and backoff. Both
  exist because `gradlew` downloads `gradle-<ver>-all.zip` from `services.gradle.org`, which redirects
  to GitHub's release CDN: on 2026-08-12 that CDN returned **503** and killed a Play release before
  compilation started. The cache removes the download on warm runs; the retry covers a cold cache and
  isolates a bootstrap failure from the long build, so a transient CDN blip cannot fail a release.
- **The `ios` lane repoints code signing before `build_app`.** `ios/HealthBingo.xcodeproj`'s Release
  config is `CODE_SIGN_STYLE = Manual` with a stale hardcoded `PROVISIONING_PROFILE_SPECIFIER`
  (`healthbingo0325`) left from manual development. `build_app`'s `export_options` only affects the
  export step — the **archive** signs with whatever the `.pbxproj` says. So the lane calls
  `update_code_signing_settings` between `increment_build_number` and `build_app`, repointing at
  `ENV["sigh_com.healthbingo.app_appstore_profile-name"]` (the var `match` itself sets) with
  `code_sign_identity: "Apple Distribution"`, scoped to `build_configurations: ["Release"]` so local
  Debug signing is untouched.
- **Ruby is set up differently per job.** The `android` job (ubuntu) uses `ruby/setup-ruby@v1`; the
  `ios` job uses a plain `bundle install` against the runner's rbenv Ruby. `ruby/setup-ruby@v1` is
  **not** usable on the self-hosted Mac — its macOS support hardcodes `/Users/runner`, which does not
  exist there, so it fails `EACCES: permission denied, mkdir '/Users/runner'`.
- **`upload_to_app_store` runs with `skip_app_version_update: true`.** Without it, `deliver` calls
  `ensure_version!` to create-or-match an App Store version from `app_version` (the Xcode project's
  `MARKETING_VERSION`) before uploading the binary. The App Store version for this app is managed by
  hand in App Store Connect (App Review's own UI is the only place to fix a rejected submission's
  flagged items, attach IAPs, or reply to review notes), so `ensure_version!`'s own version lookup
  doesn't reliably recognize an already-existing version created/renamed through the web UI —
  2026-09-02 it failed with both "You cannot create a new version of the App in the current state"
  and "The version number has been previously used" against a version that already existed. Setting
  `skip_app_version_update: true` skips `verify_version` entirely (guarded in `deliver/runner.rb:58`),
  so the lane only uploads the binary; the version itself must already exist in App Store Connect with
  the same string as `MARKETING_VERSION` before dispatching, or the build has nothing to attach to.
- **`upload_to_app_store` also runs with `run_precheck_before_submit: false`.** `precheck` (deliver's
  automated guideline scanner) refuses to check In-App Purchases under API-key auth — "Precheck
  cannot check In-app purchases with the App Store Connect API Key (yet)" — and this repo's security
  hardening rules forbid the alternative (personal Apple ID login on the CI runner). Since
  `submit_for_review: false` already means this lane never actually submits anything, precheck had
  nothing to gate and was just a guaranteed failure once the app carried IAPs. The binary upload
  itself succeeds independently of this — confirmed 2026-09-02 the `.ipa` reached App Store Connect
  before precheck failed and killed the job.

#### App Review resubmission checklist

- **Guideline 5.1.1(v) (account deletion) has been flagged twice** (2026-09-16 and 2026-09-22) even
  though the app has had real, permanent self-service deletion the whole time
  (`DELETE /api/user/me` → `deleteMyAccount` in `apps/backend/src/controllers/user.controller.ts`,
  triggered from the "Delete Account" button on the mobile Profile screen — see
  `docs/features/user-auth.md`). Both times the fix was **not a code change**: App Review wants a
  screen recording of the complete flow attached to the **Notes field of the App Store Connect App
  Review Information section**, and that attachment does not appear to carry over automatically
  between submissions — attach it again on every resubmission, not just the first.
  - `deleteMyAccount` refuses to delete while the account is **hosting a live challenge** (409, to
    protect other participants — see `docs/features/user-auth.md`). Record with an account that
    either hosts nothing or has finished/cancelled its hosted challenges first, or the recorded flow
    will end in a visible error instead of a completed deletion.
  - **The third rejection (2026-10-19, same build 1.2.0/16) was a real bug, not evidence:** the
    "Delete Account" button only rendered in Profile's `view` mode, and every *fresh* account opens
    Profile in `setup` mode (no account-creation path sets country/timezone) — so a reviewer who
    creates a new account, as Apple's message invites, never sees it. Fixed 2026-10-21 by rendering
    it in every mode but `edit`; mechanism in `docs/features/user-auth.md` § *Account deletion*. When
    recording the evidence, use a **brand-new account** so the recording shows the same screen a
    reviewer gets, not a completed profile.
- **Build 1.2.0 (18), 2026-11-03 — 5.1.1 cleared; two new findings.** (a) **3.1.1 "no restore
  mechanism"** for the consumable challenge products → "Restore Purchases" on Profile, see
  `docs/features/challenge-payments.md` § *Restore purchases*. (b) **2.1(b) "Upgrade to Pro could not
  be found in the binary"** — the product is only reachable from the Settings screen of a **paid
  Premium** challenge the demo account organizes, so a reviewer who never completes a Premium purchase
  never sees it. Before resubmitting: confirm in App Store Connect → Monetization → In-App Purchases
  that the product ID is exactly `com.healthbingo.app.challenge.upgrade_pro`, its status is not
  *Developer Action Needed*/*Rejected*, and it is attached to the version; then the Notes must spell
  out the path (Host → Premium → pay → challenge Settings → "Upgrade to Pro") and the recording must
  show **all three** sandbox purchases (Premium, Pro, Upgrade) plus Restore Purchases, starting from
  the Home Screen on a physical device with the demo account.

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
| `APPLE_TEAM_ID`                    | ios     | Apple Developer Team ID (`Appfile`)     |


The Fastfile (`apps/mobile/fastlane/Fastfile`) reads these from the environment.

---

## iOS runner — self-hosted Mac VDS

Per `docs/decisions/0004-self-hosted-macos-runner.md`, the `ios` job in `mobile.yml` runs on a
self-hosted runner (`[self-hosted, macOS]`) instead of GitHub-hosted `macos-14`. The
`android` job stays on `ubuntu-latest` — it has no macOS dependency, so it doesn't belong on the
Mac VDS.

**No custom `xcode` label** — an earlier version of this doc/workflow specified
`[self-hosted, macOS, xcode]`, but the actual registered runner only carries the default
`self-hosted`/`macOS`/`ARM64` labels GitHub assigns automatically (no custom label was ever added
during `./config.sh`). Since `runs-on` requires **every** listed label to match, the `ios` job sat
at "Waiting for a runner to pick up this job..." indefinitely with no error. Fixed by dropping
`xcode` from `runs-on` — with only one self-hosted runner registered, `[self-hosted, macOS]` is
already unambiguous. If a second Mac runner is ever added, reconsider adding real distinguishing
labels at registration time (matching whatever `runs-on` actually requests).

### One-time machine setup

0. **Install the runner outside `~/Documents`, `~/Desktop`, `~/Downloads`, and iCloud Drive.**
  Those folders are TCC-protected on macOS; a GUI app (Terminal) gets access via consent prompt,
  but a headless `launchd` LaunchAgent never gets that prompt, so the service fails with
  `getcwd: cannot access parent directories: Operation not permitted` / exit `126` even though
  running `./run.sh` manually works fine. Use `~/actions-runner` (home directory root) or
  `/usr/local/actions-runner` instead.
1. **Xcode.** Install the version matching RN 0.78's supported range from the Mac App Store or
  [xcodes](https://github.com/XcodesOrg/xcode-install), accept the license
  (`sudo xcodebuild -license accept`), and pin it explicitly:
   ```
   sudo xcode-select -s /Applications/Xcode.app
   xcodebuild -runFirstLaunch
   ```
2. **Command Line Tools, Homebrew, rbenv:**
   ```
   xcode-select --install
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   brew install rbenv ruby-build
   rbenv install 3.2.2   # match the android job's ruby/setup-ruby version in mobile.yml
   rbenv global 3.2.2
   ```
   The `ios` job runs a plain `bundle install` against this rbenv Ruby (it cannot use
   `ruby/setup-ruby@v1` — see the Fastlane rules above). On a machine that has already built the app
   locally, rbenv's environment is usually in place and the launchd runner finds it with no extra
   `PATH` setup. On a **from-scratch** rebuild, if the non-interactive runner process reports
   `command not found`, add `eval "$(rbenv init -)"` to a file non-interactive shells source —
   `~/.zshenv`, which loads for both interactive and non-interactive shells, not just `~/.zshrc`.
3. **A dedicated, non-admin `ci` user** to run the runner service and builds — do not run CI under
  your personal login. **Enable automatic login for this user specifically** (System Settings →
  Users & Groups → Login Options) and disable sleep (System Settings → Lock Screen / Energy) — see
  the note below on why, unlike a typical hardened server, this box needs auto-login. Enable
  FileVault; SSH key-only access.
4. **Install the GitHub Actions runner** (repo-level, per the earlier decision): repo →
  **Settings → Actions → Runners → New self-hosted runner** → follow the generated `./config.sh`
  command as-is. The default `self-hosted` + `macOS` (+ architecture, e.g. `ARM64`) labels GitHub
  assigns automatically are sufficient — `mobile.yml`'s `ios` job targets `[self-hosted, macOS]`
  only, no custom label needed.
5. **Run it as a launchd service — without `sudo`:**
   ```
   cd actions-runner
   ./svc.sh install
   ./svc.sh start
   ```
   On macOS the runner installs as a **LaunchAgent** (`~/Library/LaunchAgents/...plist`), not a
   LaunchDaemon — `sudo` is rejected outright (`Must not run with sudo`). A LaunchAgent only runs
   while its owning user has an active session, which is exactly why auto-login is required in
   step 3 — without it, the runner goes offline on every reboot/logout instead of restarting
   headlessly like a GitHub-hosted runner would.
   - If `./svc.sh status` repeatedly shows a PID once and then `- 126` (exit 126), check
     `~/Library/Logs/actions.runner.<...>/stderr.log` for the real cause before guessing further.
     Two distinct issues produce the same `126`:
     - **Installed under `~/Documents`/`~/Desktop`/`~/Downloads`/iCloud Drive** (TCC-protected —
       see step 0). Symptom: `getcwd: cannot access parent directories: Operation not permitted`.
       Fix: move the runner directory out of those folders, then `./svc.sh uninstall` +
       `./svc.sh install` + `./svc.sh start` from the new location.
     - **Quarantine flag from the `curl`/`tar` download** — Terminal clears it for interactive
       runs but `launchd` hits it fresh. Fix:
       ```
       xattr -dr com.apple.quarantine ~/actions-runner
       ./svc.sh uninstall
       ./svc.sh install
       ./svc.sh start
       ```
6. **Fastlane match — bootstrap the cert repo once** (from any machine with access, not
  necessarily the runner, run from `apps/mobile`): `bundle exec fastlane match appstore` using a
  *read-write* Apple ID/API key, which creates and pushes certs/profiles to the `MATCH_GIT_URL`
  repo. `apps/mobile/fastlane/Matchfile` does **not** set `readonly` — it's intentionally left at
  match's own default (`false`) so this bootstrap step can create certs. CI is still safe: the
  `ios` lane in `apps/mobile/fastlane/Fastfile` passes `readonly: true` explicitly on every call,
  so the runner itself can never create/revoke certs, only consume the ones already pushed here.
7. **Add the repo secrets** from the table above under **Settings → Secrets and variables →
  Actions** (same place regardless of hosted vs self-hosted runner).

### Security hardening (non-negotiable for a persistent, physical runner)

- The runner must never execute `pull_request`-triggered workflow content (`mobile.yml` already
  gates `ios`/`android` to `if: github.event_name != 'pull_request'` — don't loosen this to add PR
  builds without moving PR validation to a job that stays off this runner).
- No personal Apple ID or personal credentials on the box — API-key-based auth only
  (`APP_STORE_CONNECT_API_KEY_*`), which is what the Fastfile already uses.
- `fastlane match` runs `readonly: true` from CI; `setup_ci` (called in the Fastfile's
  `before_all`) creates a temporary keychain per run instead of polluting the login keychain.

### Ongoing maintenance

- Pin and document the Xcode version here when it changes (RN upgrades often bump the minimum).
- Periodically clear stale caches so builds stay reproducible — a persistent runner keeps
  DerivedData/CocoaPods/Gradle caches between runs (a speed win, but a source of stale-cache bugs
  if never cleared):
   ```
   rm -rf ~/Library/Developer/Xcode/DerivedData/*
   cd apps/mobile/ios && bundle exec pod cache clean --all
   ```
- Monitor runner liveness (repo → Settings → Actions → Runners shows online/offline) — an offline
  Mac VDS silently blocks every iOS release until noticed.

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
3. Config vars: **`NODE_ENV`** — `stage` on the stage app, `production` on the prod app — plus the
  backend's app secrets (Stripe, Firebase, JWT, Apple, etc. — see `apps/backend/.env.example`).
  - **`NODE_ENV=stage` is deliberate, not a typo.** It is what keeps `/api/test/*` mounted on stage
    and off in production (`routes/index.ts`, `docs/api.md`). `src/database/config.js` already has a
    matching `stage` key with the same SSL options as `production`, so `sequelize-cli` release
    migrations behave identically. Nothing in the codebase branches on `NODE_ENV === 'production'` —
    the three runtime checks all compare against `'development'` — so stage keeps prod's behaviour
    (Postgres SSL on, error stacks sanitised).
  - **Side effect:** Heroku prunes devDependencies only when `NODE_ENV=production`, so the stage slug
    retains them and is slightly larger. Harmless today (every backend devDependency is build-time
    only), but it means a runtime dependency mistakenly placed in `devDependencies` would work on
    stage and fail in production. Set `NPM_CONFIG_OMIT=dev` on stage if that ever needs closing.
  - **`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`** must all be set —
    the admin credential (`env.firebaseServiceAccount`) is built from these three env vars in
    `config/env.ts`; no key file is shipped or read. Copy the values from the service-account JSON;
    in `FIREBASE_PRIVATE_KEY` keep the literal `\n` escapes (they are converted back to newlines at runtime).
  - **Changing Firebase projects means four vars, not one.** `FIREBASE_DATABASE_URL` must be updated
    alongside the three above — and its **region can change**: the retired `health-bingo-a4f88`
    project was on `asia-southeast1.firebasedatabase.app`, while `healthbingo-stage` /
    `healthbingo-production` are on the default `firebaseio.com`. If only the private key is rotated,
    `firebase-admin` fails to initialize and **chat + push die silently**. Verify all four on both
    `backend-stage` and `backend-prod`. See `docs/firebase-setup.md`.
  - **Migrations no longer need `NPM_CONFIG_INCLUDE=dev`:** the `release` phase runs `sequelize-cli`,
  which is now a backend **dependency** (moved out of devDependencies on 2026-07-22 to survive
  Heroku's post-build devDep pruning). Setting the var is harmless but unnecessary. See
  `docs/known-issues.md`.
4. Because the backend uses npm workspaces, Heroku installs and builds from the **repo root** (do
  not set a subdirectory); the `Procfile` and `heroku-postbuild` target the backend workspace.

**Deploy the backend before a mobile build that sends a new field.** Request bodies are validated
with Joi schemas that reject unknown keys, so an app build that adds a field to an existing request
gets a 400 from a backend that does not know it yet. The reverse order is always safe. Confirm the
release is live (`heroku releases -a <app> -n 5`) before dispatching a store build.

**Releasing marketing consent (migration `038`).** The backend goes first, as above: the `User` model
selects the two new columns on every query, so the release must list `038` as migrated before the
new code serves traffic, and the store build with the checkbox follows. An older app build keeps
working — it sends no `marketing_consent` and is stored as no consent. The new app build against an
old backend would get a 400 on profile save when the box is changed (`updateProfileSchema` rejects
unknown keys), which is the same reason the backend goes first. The admin (Cloudflare Pages) can
deploy any time after the backend; before it, its consent filter is ignored and the download 404s.

**Releasing pricing tiers + Sign in with Apple revocation (migrations `035`–`037`).** Per
environment, stage first:
1. Before the release runs, confirm the two foreign keys `036` drops exist under Postgres's default
   names: `payments_user_id_fkey` and `payments_challenge_id_fkey` (query
   `information_schema.table_constraints`, as below). Under another name the migration fails and the
   release is rolled back.
2. Set `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (the `.p8` contents with `\n` escapes) and,
   if the Android callback differs from the default, `APPLE_REDIRECT_URI`. Without the first three,
   Apple revocation silently does nothing (`known-issues.md` #26).
3. Create the three discounted In-App Purchases in App Store Connect and have them approved before
   creating any `discounted` grant (`features/pricing-tiers.md`).
4. Merge; confirm the release output lists `035`, `036` and `037` as migrated.
5. Open the admin with the browser console open and visit every page: the Content-Security-Policy in
   `apps/admin/public/_headers` blocks anything it does not list. Cloudflare's Rocket Loader must be
   off for the admin project — it injects an inline script.
6. Only then dispatch the mobile builds — the new build sends `authorizationCode` in
   `POST /api/auth/apple`, which the previous backend rejects.

**Diffing stage vs production schemas.** Local `psql` is not installed, so `heroku pg:psql` is
unavailable. Pull `DATABASE_URL` per app (`heroku config:get DATABASE_URL -a <app>`) and query
`information_schema.columns`, `information_schema.table_constraints` + `key_column_usage`, and
`pg_indexes` through the `pg` driver, emitting sorted per-object lines for a plain text diff. A full
diff on 2026-08-04 found **zero divergences** across 15 tables / 174 columns / 43 constraints /
45 indexes — so the two environments are known-aligned as of that date.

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

### Blog publishing — deploy hook + build variable

The blog (`docs/features/blog.md`) needs two values per environment. Until both are set, posts saved
in admin do not reach the website.

| Where | Variable | Value |
|---|---|---|
| Cloudflare Pages `web-stage` / `web-prod` → Settings → Environment variables (Production) | `BLOG_API_URL` | Origin of the matching backend, no path — `https://<backend-stage app>.herokuapp.com` / `https://<backend-prod app>.herokuapp.com` |
| Heroku `backend-stage` / `backend-prod` → Settings → Config Vars | `WEB_DEPLOY_HOOK_URL` | The deploy hook URL of the matching web project (below) |

**Creating the deploy hook** (once per web project):
1. Cloudflare dashboard → **Workers & Pages** → open the project (`web-stage` or `web-prod`).
2. **Settings** → **Builds & deployments** → **Deploy hooks** → **Add deploy hook**.
3. Name it `blog-publish`; **Branch to build** = the project's production branch (`main` for
   `web-stage`, `prod` for `web-prod`). Save and copy the URL
   (`https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/<id>`).
4. `heroku config:set WEB_DEPLOY_HOOK_URL=<url> -a backend-stage` (or the Config Vars screen). Setting
   a config var restarts the dyno.

Rules:
- **Order on first rollout:** deploy the backend (migrations `039`/`040` create and fill
  `blog_posts`) and set `BLOG_API_URL` **before** the web build that contains the loader runs. A
  Cloudflare build without `BLOG_API_URL` fails on purpose and leaves the previous site live.
- **`turbo.json` must list every variable the web build reads** (`@healthbingo/web#build` → `env`).
  Turborepo runs in strict mode and hides undeclared variables from the task, so an undeclared
  `BLOG_API_URL` / `CF_PAGES` publishes an **empty blog with a green build**. The task also has
  `cache: false`, because the posts are an input Turborepo cannot see.
- **The hook URL is a secret.** Anyone holding it can trigger builds; it carries no other access.
  Rotate by deleting the hook and creating a new one.
- **Cross the environments and the wrong site rebuilds.** `backend-stage` must hold the `web-stage`
  hook, and `web-stage` must read `backend-stage`.
- **Checking a publish:** the project's **Deployments** list shows a deployment with trigger
  *Deploy hook* within seconds of pressing **Update Website** in admin. None appearing means the config var is
  missing or wrong (admin shows "Website updates are not set up on this server yet" or "The website
  host did not accept the update request"). A failed build there means the API or an image was unreachable; **Retry deployment**.
- Free-plan Pages projects allow 500 builds a month; every **Update Website** uses one.

**Production domains — two hosts, two providers (observed 2026-11-26).** Only `www` is on Cloudflare:

| Host | DNS | Served by |
| --- | --- | --- |
| `www.healthbingo.com.au` | CNAME → `healthbingo-web.pages.dev` | Cloudflare Pages (`web-prod`), valid certificate |
| `healthbingo.com.au` (apex) | A records → Wix (`185.230.63.x`) | Wix, which 301s to `https://www.…` |

The zone's nameservers are Wix's (`ns8`/`ns9.wixdns.net`); mail is Google Workspace (MX
`aspmx.l.google.com`). So the apex's certificate is issued and renewed by **Wix**, not Cloudflare, and
nothing in this repo or the Pages project controls it. Any public link must use the `www` host
unless the apex is known healthy — see `known-issues.md` #24. If the zone is ever moved to
Cloudflare, copy the MX/SPF/DKIM records first or `support@healthbingo.com.au` stops receiving mail.

---

## Branch & first-time setup checklist

1. Create the GitHub remote and push `main`.
2. Create `dev` and `prod` branches from `main`.
3. Add the mobile secrets (table above) under repo **Settings → Secrets and variables → Actions**.
4. Create the two Heroku apps + Postgres add-ons; wire GitHub auto-deploy (`main`→stage,
  `prod`→production); set config vars (`NODE_ENV=production` + app secrets).
5. Create the four Cloudflare Pages projects with the build settings above and per-env variables,
  then the blog deploy hooks (*Blog publishing* above).
6. Author `apps/mobile/fastlane/{Fastfile,Appfile}` with the four lanes the workflow calls.
7. Confirm the CI gate is green (`npm run lint` + `npm run check` from the root).

