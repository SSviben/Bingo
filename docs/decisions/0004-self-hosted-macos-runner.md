# 0004 — Self-hosted macOS runner for iOS CI/CD

- **Status:** Accepted
- **Date:** 2026-07-13

## Context
ADR 0003 set mobile deploys to run on GitHub Actions + Fastlane, with both the `android` and
`ios` jobs on GitHub-hosted `macos-14` runners. The team now operates its own Mac VDS
(persistent macOS machine), and GitHub-hosted macOS runners are the most expensive and most
build-time-limited runner class GitHub offers.

## Decision
- **`ios` job → self-hosted runner** on the Mac VDS, labeled `[self-hosted, macOS]` (GitHub's
  automatic default labels — no custom label added; with a single Mac runner registered, these are
  already unambiguous). Xcode builds are the only part of the mobile pipeline that require macOS
  at all.
- **`android` job → `ubuntu-latest`** (GitHub-hosted). Android has no macOS dependency; keeping
  it off the Mac VDS frees that machine for iOS builds only and keeps Android builds on cheap,
  disposable infrastructure.
- The self-hosted runner only ever runs jobs gated to `workflow_dispatch` (as of 2026-08-04 the
  `ios` job's `if` requires `github.event_name == 'workflow_dispatch'` — stricter than the earlier
  `!= 'pull_request'`, since the push trigger is gone entirely) — it never
  executes `pull_request`-triggered workflow content, including from forks. This is a hard
  requirement: a self-hosted runner executing arbitrary PR content is a code-exec risk to a
  physical/persistent machine, unlike a GitHub-hosted runner which is destroyed after each job.
- Code signing uses `fastlane match` in `readonly` mode plus `setup_ci` (called in `before_all` in
  the Fastfile) to create a temporary keychain per run, since — unlike GitHub-hosted ephemeral
  runners — this machine's keychain persists between builds.

## Alternatives considered
- **Keep both `android`/`ios` on GitHub-hosted `macos-14`.** Rejected: no longer necessary once a
  Mac VDS exists, and GitHub-hosted macOS minutes are the most costly runner class.
- **Move `android` to the Mac VDS too (single self-hosted runner for both).** Rejected: Android has
  no macOS requirement, so this would only add contention on the one Mac VDS for no benefit.

## Consequences
- Operating the Mac VDS (OS updates, Xcode version, runner service uptime, disk/cache hygiene) is
  now the team's responsibility instead of GitHub's — see `docs/deployment.md` for the operational
  setup and maintenance checklist.
- The Mac VDS is a single point of failure for iOS ships (TestFlight + App Store); an offline
  runner blocks iOS releases until it's back up. No redundancy is in place yet — flagged in
  `docs/known-issues.md` if this becomes a problem in practice.
- `apps/mobile/fastlane/{Fastfile,Appfile,Matchfile}` are now authored (previously tracked as
  missing in `docs/known-issues.md`); the `apps/mobile/Gemfile` gained `fastlane` and `base64`.

See `docs/deployment.md` for the runner setup and maintenance guide.
