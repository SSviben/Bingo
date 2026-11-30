# Known Issues

Active bugs, tech debt, and flagged risks — **open items only**. Resolved issues are deleted from
this file, not archived here; their resolution lives in `docs/changelog.md` and in whichever
canonical doc now describes the behaviour. Numbering is stable per item so older changelog entries
that reference "#7" keep pointing at the right thing.

## Risks

### 12a. No monitoring or alerting on deploys and releases
Deploys are currently healthy; this is about the **absence of a signal if one stops**. Two known
blind spots, both silent by design:

- **iOS releases.** No redundant self-hosted runner exists. If the Mac VDS goes offline, TestFlight /
  App Store deploys queue and stall with no alert.
- **Backend auto-deploy.** Nothing verifies `backend-stage`'s deployed SHA still matches
  `origin/main` (or `backend-prod` against `prod`). A blocked or failed Heroku deploy leaves no
  failed release in the activity feed — the absence of a release is the only symptom, which is why a
  2026 stall went 8 days unnoticed.

Sketch for the backend half, if picked up: a scheduled GitHub Actions job comparing the deployed
slug's `commit` (Heroku API `/apps/<app>/releases` → `/apps/<app>/slugs/<id>`) against the branch
HEAD. Traps — `schedule` triggers only run from the **default branch**; `HEROKU_SLUG_COMMIT` is not a
shortcut (needs `heroku labs:enable runtime-dyno-metadata`); allow a grace window so a deploy in
flight isn't flagged; GitHub's scheduled-workflow failure notification only emails the workflow
file's last committer, so wire a real alert. See `docs/deployment.md`.

### 23. Firebase chat auth — console steps still outstanding
The 2026-08-06 fix for `permission-denied` on every mobile RTDB listener is complete **in code**, but
two steps cannot be done from this repo and chat stays broken until both land. See
`docs/features/chat.md` § *Authorizing the mobile RTDB reads*.

- **Publish the rules** in `database.rules.json` to the RTDB **Rules** tab of *both* Firebase
  projects (stage and prod). Committing the file does not deploy it.
- **Enable Authentication** (Build → Authentication → Get started) in both projects. No sign-in
  provider is needed; without this, custom-token sign-in fails `CONFIGURATION_NOT_FOUND`.

The iOS pod-link step (2026-08-31) is resolved: `RNFBAuth` now builds. Two independent bugs were
stacked — `apps/mobile/node_modules` never actually had `@react-native-firebase/auth@23.7.0`
installed despite it being in `package.json`/`package-lock.json` (autolinking silently skipped it,
so `pod install` never saw it either), and separately the `Podfile`'s `post_install` `fmt`-header
patch (`ios/Podfile:38-43`) writes over files CocoaPods extracts read-only, which fails
`PhaseScriptExecution`-style on *any* clean `pod install` — including a cache-cleared self-hosted Mac
CI run. Fixed by running `npm ci` in `apps/mobile` and adding `File.chmod(0644, file)` before the
`File.write` in the Podfile. `ios/Podfile`, `ios/Podfile.lock`, and `ios/HealthBingo.xcodeproj/project.pbxproj`
now reflect the relinked `RNFBAuth`/`FirebaseAuth`/`FirebaseAuthInterop` pods.

### 24. Apex `healthbingo.com.au` serves an expired TLS certificate
Found 2026-11-26 from the client's report that the App Store "Developer Website" link warns "not
secure". `https://healthbingo.com.au` (no `www`) presents a certificate that **expired 2026-09-02**
(Google Trust Services, issued 2026-06-04, served by Wix); `https://www.healthbingo.com.au` is fine.
`http://healthbingo.com.au` also lands on the broken HTTPS apex via a 301. Hosting layout in
`deployment.md` § *Production domains*. Nothing in the repo can fix it — both steps are console work:

- **App Store Connect** — set the app's Marketing URL (and check Support / Privacy Policy URLs) to
  `https://www.healthbingo.com.au`. [UNKNOWN — needs verification] the value currently stored there;
  the symptom implies the apex or an `http://` URL.
- **The apex itself** — get Wix to reissue the certificate, or move the zone to Cloudflare and attach
  the apex to `web-prod` with a redirect to `www`. Needed regardless of the App Store link: anyone
  typing the bare domain hits the warning.

**Likely collateral, unverified on a device:** Android "Sign in with Apple" uses
`APPLE_REDIRECT_URI = https://healthbingo.com.au/auth/apple/callback` (`apps/mobile/src/config/index.ts`),
the apex. Apple's `form_post` therefore goes to Wix — expired certificate, and even with a valid one
Wix answers 301, which drops the POST body before it reaches the Pages Function on `www`. If the apex
moves to Cloudflare Pages this resolves itself; otherwise the redirect URI must change to the `www`
host in the Apple Services ID, the mobile constant, and `features/marketing-website.md` §6 together.

### 25. Invite codes fail for "Sign in with Apple" + Hide My Email accounts
Found 2026-11-30 from a client report on TestFlight (stage): an invited participant entered a valid
code and got **"You are not invited to this challenge"**. Invitations are matched by **email, not by
code alone** — `getChallengeByInvitationCode` and `joinChallenge`
(`apps/backend/src/controllers/challenge.controller.ts`) both look up the participant row with
`getParticipantByEmailAndChallengeId(req.user.email, …)`, an exact, case-sensitive match, and require
it to be `PENDING`. An account created through Sign in with Apple with *Hide My Email* has a
`…@privaterelay.appleid.com` address, so it never matches the real address the organizer invited.

- **Who is affected:** every Hide My Email user, on both platforms and both environments. The same
  check also rejects any casing difference between the invited and the account email.
- **Symptom is misleading:** the toast does not say which email the account is signed in with, so
  the organizer reads it as a store/TestFlight access problem.
- **Cosmetic side effect:** the default display name comes from the email prefix
  (`apps/backend/src/utils/displayName.ts`), so these accounts start with a random-looking name.
- **Workaround:** invite the relay address shown on the participant's Profile screen, or have them
  sign in with the invited email instead.

Not fixed — the options change who may join a challenge, which is a product decision: (a) clearer
error naming the signed-in email, (b) case-insensitive email match, (c) let a valid code admit any
signed-in user (subject to plan capacity) instead of requiring a pre-invited email.

### 25. Review findings left open (2026-11-30)
From the whole-project review; each needs a device, a product decision or a larger change.

- **Root-level `navigate` pushes instead of resetting** (mobile). After sign-in, back-swipe can reach
  the sign-in screen, and old PlayChallenge/Dashboard stacks stay mounted with their listeners. Logout
  and the paid PayChallenge screen are handled; the general fix (`reset` / `pop: true` at every
  root-level navigation) needs device testing.
- **Account deletion does not revoke the Sign in with Apple token** (guideline 5.1.1(v) risk). Needs
  the Apple authorization code captured at sign-in and Apple's revoke endpoint.
- **Notification handler** (`useNotificationHandler.ts`, `useFCM.ts`): listeners registered after an
  async setup may outlive a cleanup, and an Android cold-start tap can navigate to Chat before
  challenges load. Not confirmed on a device.
- **Restore Purchases with two pending transactions for the same product** reads a stale challenge
  list inside its loop. Not traced end to end.
- **Admin can delete a user who organizes live challenges**, which cascades those challenges away for
  other players. Self-delete has a guard; whether admin delete should is a product decision.
- **`expireElapsedChallenges` does its date maths in the server's zone**, not Sydney, and weeks spent
  `INACTIVE` are not credited.
- **The nightly cron runs inside the web process**, so more than one web dyno would run it twice.
- **Admin tokens live in `localStorage`.** No XSS sink was found, so there is no current exploit path.

## Tech debt

### 7. File-size budget violations
Files exceeding the CLAUDE.md budgets (UI ≤300 lines, logic ≤200). None are bugs — they are
behaviour-preserving split candidates. Vendored shadcn `apps/admin/src/components/ui/*` are
**exempt** (third-party generated — see `conventions.md`). Split incrementally, one file per change,
with a typecheck/build after each.

Counts re-measured 2026-08-05; the mobile list was previously incomplete (5 of 19 entries).

- **Backend** (`src/`, ≤200) — 10 files: `controllers/challenge.controller.ts` (688),
  `controllers/user.controller.ts` (438), `services/firebase.service.ts` (371),
  `controllers/payment.controller.ts` (486), `controllers/auth.controller.ts` (387),
  `services/email.service.ts` (350), `controllers/adminChallenge.controller.ts` (336),
  `services/database.service/payment.service.ts` (258), `controllers/leaderboard.controller.ts` (222),
  `jobs/pointCalculator.ts` (204).
- **Admin** (`src/pages`, ≤300) — 2 files: `ChallengeManagement.tsx` (443), `Revenue.tsx` (397).
  These carry tangled page state, so they were excluded from the
  "safe files only" pass. No admin hook/service/store exceeds the logic budget.
- **Mobile** (`src/`, UI ≤300) — 15 files: `screens/play-challenge/Chat.tsx` (530),
  `screens/play-challenge/Leaderboard.tsx` (475),
  `components/play-challenge/Sidebar.tsx` (418), `screens/play-challenge/Bingo.tsx` (400),
  `screens/create-challenge/PayChallenge.tsx` (369), `components/common/BingoCard.tsx` (399),
  `screens/dashboard/ChallengesList.tsx` (378),
  `screens/create-challenge/InviteParticipants.tsx` (387),
  `screens/dashboard/Profile.tsx` (385), `components/play-challenge/InviteModal.tsx` (363),
  `screens/play-challenge/Settings.tsx` (328), `components/play-challenge/UpgradeToProModal.tsx` (369),
  `components/play-challenge/PaymentModal.tsx` (319),
  `screens/create-challenge/CardSetup.tsx` (305),
  `components/play-challenge/AddCustomCardModal.tsx` (301).
  (2026-08-11: `components/common/HostTutorialOverlay.tsx` left the list, 305 → 286, when the
  placement maths moved to `utils/tooltip-position.ts` and the card to `TutorialTooltipCard.tsx`.
  `CardSetup.tsx` 450 → 305 and `Bingo.tsx` 449 → 400 the same day, both by moving their tutorial
  wiring into hooks — so those two are now marginal rather than the worst offenders.)
- **Mobile** (`src/`, logic ≤200) — 3 files: `services/sound.service.ts` (343), `hooks/useAuth.ts` (266),
  `hooks/useBingoData.ts` (238).

Mobile cannot be visually verified without a native build, so its component splits stay deferred; its
three logic files are the safer starting point. Re-measure before splitting — these drift with every
change.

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
makes sense — `@healthbingo/tsconfig` (backend + admin + `packages/domain` + `packages/utils`),
`@healthbingo/eslint-config` (`./node` for backend, `./react` flat for admin); mobile stays on the
React Native presets. Align opportunistically on upgrade.


## How to use this file
Add open issues with enough context to act on: what, where, why it matters. When an issue is
resolved, **delete its entry** and record the resolution in `docs/changelog.md` — plus the canonical
doc that now owns the behaviour (`deployment.md`, `api.md`, the relevant `modules/*.md`, …). Do not
keep resolved issues here; a reader must be able to trust that everything in this file is live.
