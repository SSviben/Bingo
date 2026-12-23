# Changelog

One entry per session that touches code or documents. Newest first.

**Entry format — keep it short.** State *what changed and why it mattered*, name the files, and point
at the canonical doc that now owns the detail. Do **not** re-explain a fix here that
`known-issues.md`, `deployment.md`, `api.md`, or a `features/*.md` already describes — that
duplication is what made this file 1,400 lines. Git history holds the diffs; this file holds the
reasons. Aim for 3–8 lines.

**Retention is by usefulness, not age.** An entry earns its place only while it would still change
what a session does — typically because it records a *rejected* alternative, links causes across
issues, or covers work not yet committed. Once its durable content lives in a canonical doc, delete
it; `git log` holds the narrative. Entries predating 2026-08-05 were removed on 2026-08-16 for exactly
that reason.

## 2026-12-23 — Lower prices, and AUD for Australian users on Android

**Task:** update (client request). **Apps:** domain, backend, mobile, admin. New price list and a
currency chosen from the profile country; rules in `features/pricing-tiers.md` § *Currency*. Revenue is
now reported per currency, which changes the `/revenue/*` response shape, so backend and admin must
deploy together. Rejected: live exchange rates (prices would drift and look odd) and switching old app
versions to AUD (they print "USD"). Rejected: deriving the upgrade price as Pro minus Premium (the
App Store upgrade prices are a cent lower). Needs an Android release; the developer has already set the
App Store Connect prices. Prices, intent replacement and revenue SQL verified by a throwaway script; no live
Stripe payment or device run yet.

## 2026-12-16 — Discounted Apple product IDs changed to `premium_2`, `pro_2`, `upgrade_pro_2`

**Task:** update. **Apps:** domain (used by backend and mobile), docs. The original Premium ID was
lost when its App Store Connect product was deleted, and the developer chose `_2` for all three; rule in `features/pricing-tiers.md` § *Open questions*.
Rejected: only setting `APPLE_IAP_PREMIUM_DISCOUNTED_ID` on the backend, because the mobile Restore
Purchases mapping uses the package default. Needs a backend deploy **and** a new iOS build.

## 2026-12-15 — Production website published an empty blog

**Task:** bug fix. **Apps:** web (build config), docs. The first `prod` deploy of the admin-managed
blog succeeded but contained no posts: Turborepo hid `BLOG_API_URL` and `CF_PAGES` from the build, so
the guard that should fail the build never fired. Declared both in `turbo.json`; rule in
`deployment.md` § *Blog publishing*. Verified locally with `npm run web:build`: no URL fails, the
production API yields the three posts.

## 2026-12-11 — Blog moved from Markdown files to admin-managed posts

**Task:** new feature (client wants to edit the blog herself). **Apps:** domain, backend, admin, web,
docs. Posts live in `blog_posts`, are written in a TipTap editor in admin, and the still-static site
fetches them at build time; a Cloudflare deploy hook rebuilds it when an admin presses Update
Website (or accepts the popup after a save). Spec:
`features/blog.md`; console steps: `deployment.md` § *Blog publishing*. **Rejected:** rebuilding automatically on every save (the developer asked for an explicit button +
popup so several edits share one build); posts as
Markdown files in S3 (a Word-like editor produces HTML, and S3 gives no index, drafts or unique
slugs); server-rendering the blog (the Cloudflare adapter would replace `functions/`, which carries
the Sign in with Apple relay); a public S3 prefix for images (the build mirrors them instead).
**Not run end to end:** migrations `039`/`040`, the S3 upload and the deploy hook have never touched
a real database, bucket or Pages project. Verified: typecheck + lint (all three apps), sanitiser and
slug helper in isolation, and a web build against a mock API.

## 2026-12-11 — Promo label on the plan cards for discounted users

**Task:** update (client request). **Apps:** domain, backend, mobile, admin, docs. A discounted
grant's `note` is now returned as `promo_label` by `GET /api/payment/pricing` and shown as a pill
above the price on the Premium and Pro cards (`PriceCard.tsx`, whose header became a flex row instead
of an absolutely positioned price). Rules in `features/pricing-tiers.md` § *Grants*. A separate
"promo label" column was rejected: the client asked to reuse Note, so **notes on existing discounted
grants become visible in the app**; the admin's Edit action now covers every non-ended grant and
includes the note, so a label can be corrected in place. Typecheck + lint pass; **not run on a device** — check the card
header with and without a label, on a long label, and for a standard user.

## 2026-12-11 — Weight Loss hint on a non-Pro plan gets a "Switch to Pro" link

**Task:** update (client request). **Apps:** mobile, docs. The purple box in `DefineChallenge.tsx`
now carries the client's wording and a link back to the plan screen; behaviour in
`features/create-challenge.md` § *Mobile wizard*. Switching the plan in place was rejected: the host
would move to a dearer plan without seeing its price. Also corrected the wizard order in the docs
(`ChoosePlan` comes first). Mobile typecheck passes; **not run on a device**.

## 2026-12-11 — Admin can opt a user out of marketing

**Task:** new feature (client request). **Apps:** backend, admin, docs. **Opt out** button in the
Users table's Marketing cell → `POST /api/user/:id/marketing-opt-out`; one-way, no admin opt-in.
No migration: the withdrawal date is the existing `marketing_consent_at`. Detail in
`features/user-auth.md` § *Marketing consent*. Typecheck + lint pass; **not exercised against a
running backend or in a browser**.

## 2026-12-02 — Android targets API 36 (Play internal upload was rejected)

**Task:** bug fix. **Apps:** mobile, docs. Play refused the internal upload with `Target SDK of
artifact is too low: 24` although the bundle targeted 35; Play has required 36 for updates since
2026-08-31. `android/build.gradle` compile/target SDK 35 → 36, and `AndroidManifest.xml` opts out of
predictive back so `BackHandler` keeps working on RN 0.78. Detail in `deployment.md` (Fastlane rules)
and `modules/mobile.md` § *Android SDK levels*. Release Kotlin/Java compile + manifest merge pass
locally; **no upload retried and not run on a device** — check hardware back and edge-to-edge
layout on Android 16 in the internal build.

## 2026-12-07 — Website: privacy §14, "wellness" → "health", tutorial wording

**Task:** update (client request). **Apps:** web, mobile, docs. Privacy Policy §14 replaced with the
client's service-vs-marketing text (effective date left at 9 July 2026 — client to confirm). Every
"wellness" on the site became "health", including two blog slugs; the old URLs now 404 — a
`_redirects` file was written and removed at the developer's request. Card-setup tutorial step 1 reworded
(`useCardSetupTutorial.ts`). `terms.astro` now carries the client's full Terms of Service, with
Privacy / Community Guidelines references linked; it shows no effective date because the document
has none. Web check + build pass.

## 2026-12-07 — Marketing consent: registration, Profile, Admin Dashboard

**Task:** new feature (client request). **Apps:** domain, backend, mobile, admin, docs. Optional,
unticked "Count me in!" checkbox on Sign Up and on Profile (where Google/Apple sign-ups are asked and
anyone can opt in or withdraw); two new `users` columns (migration `038`, unrun); admin Users page
gains a Marketing column, a consent filter and a CSV email-list download (`GET /api/user/export`).
Detail in `features/user-auth.md` § *Marketing consent*. Rejected: a single nullable timestamp (a
withdrawal would erase the date); a separate consent screen for social sign-ups (Profile setup is
already their first screen). Open for the client: no unsubscribe link exists until a mailing tool is chosen. **Typecheck + lint only;
not run against a database, a browser or a device.**

## 2026-12-06 — Ending a challenge early now scores the week in play

**Task:** update. **Apps:** backend, docs. `finishChallenge` used to flip the status to `FINISH` and
nothing else, so points and badges earned in the current week never reached the leaderboard and chat
went silent. It now scores and closes the in-progress week, then posts the completion message for a
challenge that had started. Order and reasons in `features/create-challenge.md` § *Related flows*.
Rejected: warning the host in the pop-up that the week would not count — it penalises players for the
host's decision. **Typecheck + lint only; not run against a database.**

## 2026-12-06 — End Challenge confirmation pop-up reworded and made a custom modal

**Task:** update (client request). **Apps:** mobile, docs. The client reported no confirmation on *End
Challenge*; the code has had a native `Alert.alert` there since the monorepo port, so why they saw
none is unexplained. Replaced it with the client's wording in the shared confirmation modal (new
`destructive` prop) so the *End Challenge* button is red on Android too. Behaviour of an early end,
including that the week in play is never scored, is now in `features/create-challenge.md` § *Related
flows*. Rejected: a new modal component — it would duplicate `BingoCompletionConfirmationModal`.
**Typecheck + lint only; not seen on a device.**

## 2026-12-01 — Website: Get-the-app panel, social links, BINGO Method cards, new FAQ

**Task:** new feature + copy updates (client request). **Apps:** web, docs. Header "Download" became
"Get the app" and opens a store-choice panel on every page (`GetAppPanel.astro`, CSS `:target`, QR on
desktop); footer gained "Follow Health Bingo" and blog posts a closing follow line, both from the new
`SOCIAL_LINKS`; BINGO Method rows lost their emoji and gained larger text; one FAQ added (18). Detail
in `modules/web.md` and `features/marketing-website.md` §5. Rejected: a `<dialog>`/Popover panel —
neither can be opened by a URL, which the QR code needs, without adding client JS. New build-time
dependency `qrcode`. The client's badge image was not used (stock-photo watermark). **`astro check` +
build pass; not viewed in a browser.**

## 2026-12-01 — Task selection shows each task once

**Task:** bug fix. **Apps:** mobile, docs. Client report: "No sugar all day" appeared four times in
task selection. Cause: the create flow sent every selected `type: 'custom'` tile as `custom_cards`, so
reusing a saved custom task in a new challenge created another `bingo_cards` row, and the catalogue
lists all of a host's rows for the category. Fixed at both ends in `utils/setup-cards.ts`: saved
custom cards now go by id, and tiles are merged by name. Detail in `features/bingo-board.md` § *One
tile per task*. Rejected: de-duplicating in `GET /api/bingo-card` — saved boards reference the hidden
ids, so their counts would vanish, and the admin uses the same endpoint. Existing duplicate rows are
left in the database. **Typecheck + lint only; not seen on a device.**

## 2026-12-01 — "Save Tasks" hidden on an already-saved bingo board

**Task:** bug fix. **Apps:** mobile, docs. Client report: a host viewing a saved future-week board saw
both *Reset Tasks* and *Save Tasks* and doubted the save. *Save Tasks* now shows only when the working
set differs from what was loaded, or the week is not `ready`; rule and files in
`features/bingo-board.md` § *Setup buttons*. Rejected: a "was reset" flag set in `handleResetTaskSetup`
— it would also need setting on every tap and custom card, where comparing against the loaded board
needs no bookkeeping. Adds lines to two files already over budget (#7). **Typecheck only; not seen on
a device.**

## 2026-12-01 — Rollover reminder no longer posted before a challenge starts

**Task:** bug fix. **Apps:** backend, docs. Client report: a challenge created Friday to start Monday
got "Your challenge rolls into a new week tomorrow!" in chat on Sunday. `sendAutoRolloverReminder`
(`jobs/notification.ts`) selected `PENDING` and `INACTIVE` challenges as well as `ACTIVE`, and treated
a missing in-progress week as week 0. It now requires `ACTIVE` plus an in-progress week below
`duration`; rule in `modules/backend.md` § Jobs. Dropping `INACTIVE` is a reading of "end of an active
challenge week", not something the client spelled out. **Typecheck only; not run against a database.**

## 2026-12-01 — Pre-release review: regressions from the review fixes, and release steps

**Task:** bug fixes. **Apps:** backend, admin, mobile, docs. Four would have bitten in production:
Revenue page crashed on a payment whose user was deleted; the nightly-run claim read the date from
the database clock and could skip a night; an Apple retry answered `already_applied` without finishing
a half-done activation; uncapped `idle_weeks` kept an abandoned challenge live forever. Plus invite
edits after publishing, restore, upload errors, logout double reset, custom-card fonts, grant badges,
sort keys, pricing retry. Detail in `features/challenge-payments.md`, `modules/backend.md`,
`features/create-challenge.md`; release order and steps in `deployment.md`. The idle-week cap
(`duration`) is a judgement call, not a client decision. Rejected: deleting a not-yet-started grant on
`end_now` (the response would have no grant to return) — it is a clear 400 instead. **Typecheck, lint
and build only; still nothing run against a database, Stripe, StoreKit, Apple or a device.**

## 2026-11-30 — Whole-project review: fixes across backend, admin and mobile

**Task:** bug fixes from a four-way review. **Apps:** domain, backend, admin, mobile, docs. Closed
the free-activation, upgrade-confirm, password-hash and receipt-matching holes, the pricing-tier
defects, and the items first left open (root navigation, Apple revocation, notification listeners,
restore, admin delete guard, Sydney-time expiry with idle weeks credited, single nightly run, admin
token storage + CSP, Apple revocation at deletion). What is
now true lives in `features/challenge-payments.md`, `features/pricing-tiers.md`,
`features/user-auth.md` and `api.md`; what remains is `known-issues.md` #25–#26. Rejected: httpOnly
cookies for the admin (third-party on the current hosts). **Typecheck + lint only:
migrations `035`–`037` are unrun and nothing was exercised against a database, Stripe, StoreKit,
Apple or a device.** `036` assumes Postgres's default constraint names `payments_user_id_fkey` /
`payments_challenge_id_fkey` — check them on stage first. Behaviour changes to watch: play endpoints
403 for non-members; uploads image-only up to 15 MB; Apple sign-in ignores a body email; admin
sessions end with the tab; root navigation resets instead of pushing.

## 2026-11-30 — Pricing tiers replace promo codes (all apps)

**Task:** new feature + removal. **Apps:** domain, backend, admin, mobile, docs. Admin-granted,
time-boxed tiers (`standard`/`discounted`/`complimentary`) for selected users or all users; promo code
deleted everywhere (the `promos` table and `challenges.promo_code` are kept). Everything lives in
`features/pricing-tiers.md`. **Typecheck + lint only: migration `035` has not been run and nothing was
exercised against a database, Stripe, StoreKit or a device.** Deploy blockers listed there: the three
discounted Apple products must exist before any `discounted` grant, and outstanding promo codes stop
working. Rejected: an array column for a grant's users (join table instead); changing
`GET /api/payment/plans` per user (would break old builds — added `/pricing` instead).

## 2026-11-26 — Client list: board clipped on narrow phones; iOS plan screen always fell back to USD

**Task:** bug fixes. **Apps:** mobile, docs. Both passed typecheck and lint only — **neither is
confirmed on a device.** (1) Samsung A05: `BingoBoard` now measures its width and shrinks the cards
to fit (cap 80dp) instead of a fixed 380dp board — `features/bingo-board.md` § *Board sizing*.
(2) `ChoosePlan`'s two concurrent `getProducts` calls cancelled each other natively; now one batched,
serialized fetch (`getProductList`), Android left on USD deliberately —
`features/challenge-payments.md` § *StoreKit product fetches must never overlap*.

## 2026-11-09 — Build 19 recording: upgrade price clipped; USD-vs-local mismatch is a TestFlight quirk

**Task:** bug fix / diagnosis. **Apps:** mobile. Client's build-19 recording showed all purchases and
Restore working, plus two defects. (1) `UpgradeToProModal` rendered the whole "$9.99 USD" label in
the 26 px amount style and it ran off the card — now split via `splitPriceLabel` into the existing
amount/currency styles, tag capped at 50 %. (2) In-app prices still USD against AUD sheets, with the
sandbox account signed in first — so the 2026-10-25 "device Apple ID is US-region" diagnosis was
**wrong**. Widely reported TestFlight behaviour: product metadata returns USA/USD there while the
sheet is local. Not fixable in code; explain it in the review notes. Production correctness still
unverified. See `docs/features/challenge-payments.md` § *Displayed price on iOS*.

## 2026-11-03 — Build 18 review: 5.1.1 cleared; added "Restore Purchases" (3.1.1), Upgrade-to-Pro not found (2.1b)

**Task:** bug fix (App Review compliance). **Apps:** mobile, docs. Account deletion finally passed.
New 3.1.1 finding: consumable challenge products with no restore mechanism. Purchases were already
account-bound server-side, but there was no affordance and no recovery for a transaction Apple
completed that the app never finished (listener lives only inside `purchaseProduct`) — organizer
charged, challenge stuck `UNPAID`. Added `getPendingPurchases` (`iap.service.ts`),
`hooks/useRestorePurchases.ts` (match each pending transaction to the single challenge it can belong
to, re-verify via the existing idempotent endpoint, finish it), and an iOS-only "Restore Purchases"
button + account-linked hint on Profile. Rejected: `getAvailablePurchases` — SK1 restore never returns
consumables. 2.1(b) "Upgrade to Pro not found" needs no code: it's only reachable from a *paid Premium*
challenge's Settings; checklist + recording requirements in `docs/deployment.md`. Detail in
`docs/features/challenge-payments.md` § *Restore purchases*.

## 2026-10-25 — iOS price now names its currency ("$39.99 AUD"); build-18 mismatch was the storefront

**Task:** bug fix / diagnosis. **Apps:** mobile. Client reported "$24.99" in-app vs "A$39.99" sheet
again on build 18. Her screenshots lack the `" USD"` suffix the fallback always carries, so StoreKit
**was** answering, with a US-storefront price. `useApplePrices` now appends the product's ISO
`currency` to `localizedPrice` so the screen says which storefront priced it. The cause given at the
time (device Apple ID region) was wrong — see 2026-11-09.

## 2026-10-23 — iOS price display: retry StoreKit, never show the USD figure on iOS

**Task:** bug fix (client-reported, build 17). **Apps:** mobile. Client saw "$34.99" in-app vs a
"$59.99" purchase sheet for Pro — the 2026-09-23 fix fell back to the USD string the instant StoreKit
hadn't answered, and Pro's USD and AUD prices are both "$…", so that reads as a wrong price.
`useApplePrices` now retries a cold/empty `getProducts` (1.5 s, 4 s) and exposes `failed`;
`applePriceLabel` shows StoreKit's price, "…" while retrying, and USD only after definitive failure.
Rejected same day: a "Price at checkout" label — a real price in the wrong currency beats a placeholder.
Also found the app runs `react-native-iap` in **StoreKit 1 mode** (no `setup()` call); docs had
credited SK2. Simulator "…" → USD is expected without a StoreKit Configuration file. Android
unchanged. Detail in `docs/features/challenge-payments.md` § *Displayed price on iOS*.

## 2026-10-21 — Third 5.1.1 rejection: Delete Account was hidden from every new account

**Task:** bug fix (App Review compliance). **Apps:** mobile. Apple rejected 1.2.0 (16) a third time
(2026-10-19, same submission `56b675cb`) for "no option to initiate account deletion" despite a working
hard-delete and an attached recording. Root cause was in the app, not the paperwork: `Profile.tsx`
rendered "Delete Account" only in `view` mode, but every freshly created account opens Profile in
`setup` mode (no sign-up path sets `country`/`timezone`), so a reviewer creating a new account never
saw it. One-condition fix (`mode !== 'edit'`). Ruled out first: the prod `DELETE /api/user/me` route is
live (401 unauthenticated), the demo account hosted no live challenge, and the 409 host-guard was not
triggered. Mechanism + the 409 guard now documented in `docs/features/user-auth.md` § *Account
deletion*; resubmission guidance in `docs/deployment.md` § *App Review resubmission checklist*.

## 2026-09-23 — iOS in-app prices now show Apple's StoreKit price, not the USD catalogue

**Task:** bug fix (client-reported pre-launch pricing issue). **Apps:** mobile. Client tested the full
iOS purchase flow: Premium showed "$24.99 USD" in-app but Apple's purchase sheet showed "$39.99 AUD"
at checkout — every iOS price display had always shown the backend's hardcoded USD catalogue
(`@healthbingo/domain` `PaymentPlans`), never StoreKit's actual localized price, so the two numbers
could never have matched on any non-US storefront. Added `getProduct` to `iap.service.ts` and a new
`useApplePrices(skus)` hook that reads `localizedPrice` from `react-native-iap`'s `getProducts`;
wired into all four iOS price displays (`ChoosePlan`/`PriceCard`, `PayChallenge`, `PaymentModal`,
`UpgradeToProModal`), falling back to the USD figure only until StoreKit resolves. Android is
untouched (Stripe there, USD is the real charge). Display-only fix — the actual charged amount is
still whatever price tier is set on each product ID in App Store Connect; worth the client
double-checking those tiers separately if $39.99 AUD itself looks off. See
`docs/features/challenge-payments.md` § *Displayed price on iOS uses Apple's StoreKit price*.

## 2026-09-22 — Redesigned post-signup empty state, cut welcome carousel to one slide

**Task:** update (client-requested UX cleanup). **Apps:** mobile. Client felt the "Active Challenges"
empty state (`components/dashboard/EmptyChallenges.tsx`, active mode) read like an ad, not a landing
page — replaced the hero photo + green banner with a "Ready to play?" layout built around a
phone-mockup screenshot (`assets/images/dashboard/phone-mockup.png`) and stacked
Join/Host buttons; the 'completed' (archived) mode is unchanged. Client also decided the 4-slide
first-run welcome carousel (`screens/Welcome/index.tsx`) was redundant since users arriving from
ads/reels already know the product — cut it down to just the first slide (logo + "Get Started"),
removing the Skip/Next step machinery and the three "Turn Habits/Track Wins/Stay Motivated" slides.
Removed now-orphaned assets (`dashboard/image.png`, `dashboard/mark.png`, `welcome/image-{1,2,3}.png`,
`welcome/mark-{2,3}.png`) and the now-dead `welcomeScreenStep` field from `welcome.store.ts` — nothing
else read it. No feature doc existed for either flow to update; `docs/modules/mobile.md`'s `Welcome/`
table row now reflects the single-slide behavior.

## 2026-09-02 — Fixed appstore-release upload: skip deliver's own version creation + precheck

**Task:** bug fix (CI/deploy). **Apps:** mobile. `npm run mobile:release:appstore` failed at
`upload_to_app_store` with "You cannot create a new version of the App in the current state" and
"The version number has been previously used," even though the `1.2.0` version already existed in
App Store Connect (renamed by hand from a stale `1.1.3` draft). Cause: `deliver`'s `ensure_version!`
tries to create-or-match a version from `MARKETING_VERSION` before every upload, and didn't recognize
the manually-managed version as a match. Fixed by adding `skip_app_version_update: true`.

A second failure surfaced right after (binary upload itself succeeded): `precheck` refuses to check
In-App Purchases under API-key auth. Since `submit_for_review: false` means this lane never submits
anything for precheck to gate, disabled it with `run_precheck_before_submit: false`. Both flags added
to `upload_to_app_store` in `fastlane/Fastfile` — confirmed via `deliver/runner.rb:58` that
`skip_app_version_update` guards the exact call that was failing. See `docs/deployment.md` §
*Fastlane & install-order rules*.

## 2026-09-01 — Fixed App Store Guideline 3.1.1 rejection: PaymentModal used Stripe on iOS

**Task:** bug fix (App Review compliance). **Apps:** mobile. A prior App Store submission (Jun 11)
was rejected on three guidelines. Two were already fixed in code before today (Sign in with Apple
in `SignIn.tsx`, real self-service account deletion via `DELETE /user/me`) — verified while
investigating, no changes needed. The third, **3.1.1** ("subscriptions can be purchased ... using
payment mechanisms other than In-App Purchase"), was still live:
`components/play-challenge/PaymentModal.tsx` (paying for an existing `UNPAID` challenge) always used
Stripe, on every platform, unlike its two sibling purchase screens which already branched
`Platform.OS === 'ios'` to Apple IAP. Fixed by adding the same branch, mirroring
`PayChallenge.tsx`'s `handleApplePurchase` — Stripe now only runs on Android in this modal too. See
`docs/features/challenge-payments.md`.

## 2026-09-01 — Fixed iOS IAP "Invalid product ID" (E_DEVELOPER_ERROR): missing getProducts call

**Task:** bug fix. **Apps:** mobile (iOS). Every native IAP purchase (Premium, Pro, and
Upgrade-to-Pro) failed with `{ code: 'E_DEVELOPER_ERROR', message: 'Invalid product ID.' }` on
`requestPurchase`. Root cause: `react-native-iap`'s iOS layer (StoreKit 1 mode — `setup()` is never
called; `RNIapIos.swift`, corrected 2026-10-23 from an SK2 attribution) only recognizes a SKU that a
prior `getProducts` call already cached —
`services/iap.service.ts`'s `purchaseProduct` went straight to `requestPurchase` and never called
`getProducts` first. Fixed by awaiting `getProducts({ skus: [sku] })` before `requestPurchase` in
`purchaseProduct`. Both call sites (`screens/create-challenge/PayChallenge.tsx`'s
`handleApplePurchase` and `components/play-challenge/UpgradeToProModal.tsx`'s `handleUpgrade`) share
this function, so the one fix covers all three products. See
`docs/features/challenge-payments.md`.

## 2026-09-01 — Fixed iOS "Pay Now" crash: orphaned Apple Pay block in PaymentModal

**Task:** bug fix. **Apps:** mobile. Tapping "Pay Now" in the play-challenge payment modal on iOS
threw `Failed to initialize payment: 'merchantIdentifier' is required`. Cause:
`components/play-challenge/PaymentModal.tsx`'s `initPaymentSheet` call requested `applePay:
{ merchantCountryCode: 'AU' }`, but `App.tsx` deliberately never sets `merchantIdentifier` on
`StripeProvider` (iOS uses Apple IAP, not Apple Pay — see `docs/features/challenge-payments.md` §
*Apple Pay / PassKit is deliberately not enabled on iOS*). The sibling call site,
`screens/create-challenge/PayChallenge.tsx`, never had this `applePay` block; `PaymentModal.tsx`'s was
an inconsistency, not intentional. Removed it — `googlePay` config is untouched, Android unaffected.

Left an orphaned `NSApplePayMerchantIdentifiers` entry in `ios/HealthBingo/Info.plist` undisturbed for
now (documented in the feature doc as a known loose end) rather than editing native Apple-Pay-adjacent
config outside this fix's scope.

## 2026-08-31 — Fixed iOS simulator build: missing RNFBAuth install + Podfile fmt-header permission bug

**Task:** bug fix. **Apps:** mobile (iOS). Xcode reported a generic
`PhaseScriptExecution failed with a nonzero exit code` on simulator build. Root cause was two stacked
bugs, not one:

1. `apps/mobile/node_modules/@react-native-firebase/auth` was never actually installed, even though
   it was declared in `package.json`/`package-lock.json` — so CocoaPods autolinking silently skipped
   `RNFBAuth` on every `pod install`. Fixed with `npm ci` in `apps/mobile`.
2. `apps/mobile/ios/Podfile`'s `post_install` hook patches every `fmt/*.h` header via `File.write`,
   but CocoaPods extracts the `fmt` pod's headers read-only — so the hook throws `Permission denied`
   on any clean `pod install` (fresh checkout, or a cache-cleared self-hosted Mac CI run). Fixed by
   adding `File.chmod(0644, file)` before the write.

Verified with a full `xcodebuild -sdk iphonesimulator build` (**BUILD SUCCEEDED**). Closes the
pod-link half of known-issues #23 — the two Firebase-console steps (RTDB rules, enable Auth) are
still outstanding.

## 2026-08-16 — Docs pass: cut decayed history, fixed a phantom file path and a stale ADR

**Task:** refactor. **Apps:** docs only. **No code changes.**
Removed the *Earlier entries* block (2026-06-19 → 2026-07-29, 74 lines) after verifying every durable
fact in it was already owned by a canonical doc — the Heroku devDep-prune trap, Metro resolution, the
`/api/test/*` allowlist, migration `031`, Node 24. It was pointers to pointers. Retention is now by
usefulness rather than age, in `CLAUDE.md` § *Document Compression*; the every-session mandate now
permits skipping an entry the canonical docs already cover, which is what produced the filler.

Two real doc↔code defects fell out of the sweep, both of the kind that sends a session hunting:
`src/config/config.ts` **never existed** (`constants/config.ts` → `config/index.ts` in one commit,
`a51571d`) yet five reference-doc spots named it; and ADR `0003` still asserted
`NPM_CONFIG_INCLUDE=dev` was required, contradicting `deployment.md` — amended, not rewritten.
Reference docs were otherwise left alone: they have no line cap by rule.

## 2026-08-16 — Google sign-in on **dev** Android: diagnosed `DEVELOPER_ERROR`, made it visible

**Task:** bug fix. **Apps:** mobile, docs. **No migration.**
Dev builds failed with a generic "Google Sign In failed" because `screens/auth/SignIn.tsx` matched
only the library's four `statusCodes`, and Android's `DEVELOPER_ERROR` is not among them — it arrives
as the raw string `'10'`. Added that branch; the toast then confirmed the cause on a device. No OAuth
client in `healthbingo-production` covers the **debug keystore's** SHA-1, so Play Services rejects the
APK locally and nothing reaches the backend. **Production sign-in works**, which isolates it: dev and
prod share package and `webClientId` and differ only in signing certificate. Dead ends ruled out and
recorded so they aren't re-investigated — the `env/*/google-services.json` project mismatch is
irrelevant (that file is FCM/RTDB only; `@react-native-google-signin` uses the runtime `webClientId`),
iOS is unaffected, and Play App Signing needs no extra client. Registering the debug key was itself
blocked — the (package, SHA-1) pair is globally unique and was still reserved by the legacy
`health-bingo-a4f88` project deleted on 2026-08-04 (`a11417e`), GCP soft-deleting for 30 days, which
also dates the regression exactly. Freeing it and creating "Android — debug keystore" **fixed dev**
(verified on device); stage stays untested. Client topology, both fingerprints, and the
delete-clients-before-deleting-a-project rule now in `features/user-auth.md` § *Google OAuth clients*.
`tsc --noEmit` clean.

## 2026-08-16 — Text inputs were invisible on a device in dark mode

**Task:** bug fix. **Apps:** mobile, docs. **No migration.**
Reported on Profile → *Display Name*: typing worked, the text did not appear. Android's `AppTheme`
inherited `Theme.AppCompat.DayNight.NoActionBar`, so in system dark mode the platform text colour
resolved to white — and the shared `components/common/Input.tsx` never set a `color`, leaving white
text on the app's hardcoded white background. Fixed at both layers: `styles.xml` now uses
`Theme.AppCompat.Light.NoActionBar` with `android:forceDarkAllowed=false` (the opt-out is required
*because* the theme is light), iOS `Info.plist` pins `UIUserInterfaceStyle=Light` against the same
defect, and `Input`/`PromoCodeField` gained explicit `color` + `placeholderTextColor`
(`WeightInputCard` the placeholder only). Rationale in `modules/mobile.md` § *Native config*; the
"never rely on a platform default colour" rule in `conventions.md` § `apps/mobile`. `tsc --noEmit`
clean; **needs a real dark-mode device check on both platforms** — the change is native-side and
cannot be verified from Metro alone.

## 2026-08-12 — Play Console flagged Google Play Billing 7.0.0; unlinked `react-native-iap` on Android

**Task:** bug fix. **Apps:** mobile, docs. **No migration.**
Play Console requires Billing Library ≥ 8.0.0 from 2026-08-31, and `react-native-iap@12.16.4` drags
`billing-ktx:7.0.0` into the AAB — despite Android paying via Stripe and never invoking the module.
Forcing 8.x cannot work (`RNIapModule.kt` uses three APIs removed in Billing 8), so
`react-native.config.js` now sets the library's `platforms.android = null`; autolinking drops
`RNIapPackage` and the Gradle project, and `android/app/build.gradle` sheds the now-orphaned
`missingDimensionStrategy 'store', 'play'`. Verified `:app:releaseRuntimeClasspath` resolves with zero
`com.android.billingclient` entries and `tsc --noEmit` clean. iOS StoreKit is untouched. The
policy reasoning and the resulting `Platform.OS === 'ios'` call-site constraint live in
`features/challenge-payments.md`.

Shipping that fix then hit an unrelated CI failure: `gradlew` 503'd fetching its own distribution from
GitHub's release CDN, killing the Play release before compilation. The Android job had **no** Gradle
cache, so every release re-downloaded ~180MB. Added `gradle/actions/setup-gradle` plus a retrying
wrapper warm-up to `.github/workflows/mobile.yml`; rationale in `deployment.md`.

## 2026-08-11 — Host tutorial tooltip landed off-screen; the overlay left `Modal` behind

**Task:** bug fix + refactor. **Apps:** mobile, docs. **No migration.**
Coach-mark tooltips rendered half off-screen and spotlit the wrong view — every cause was a
coordinate space that did not match the one being clamped against: a height from `View.measure()`
inside a `Modal` (zeros on Android), a `Modal` being a separate window, `AppNavigator` padding every
screen via `contentStyle` so the overlay box ≠ the window, and `measure()` vs `measureInWindow`
origins being mixed across one subtraction. `HostTutorialOverlay` is now an in-window overlay clamped
against **its own measured box**, with all measurement on `measureInWindow`; maths moved to the pure
`utils/tooltip-position.ts`, the card to `TutorialTooltipCard`. The Bingo tutorial moved up to
`PlayChallengeNavigator`'s `LayoutWrapper` — two of its steps point at footer icons, outside a
screen-mounted overlay's box — leaving `BingoScreen` to trigger it via `hostTutorial.store`;
`useCardSetupTutorial` owns `CardSetup`'s steps (450 → 305 lines). Rules: `modules/mobile.md`.

## 2026-08-11 — Local mobile runs now force the dev env instead of inheriting working-tree state

**Task:** update. **Apps:** mobile, docs. **No migration.**
Fastlane already forced its env per lane, but the local scripts forced nothing — `set-env` state was
sticky, so an `env:stage` run days earlier made the next `npm run mobile:android` silently build stage.
`apps/mobile/package.json`'s `start` / `android` / `ios` now prefix `node scripts/set-env.mjs dev &&`,
so the env always comes from the command, never leftover state. Escape hatch and rationale in
`features/mobile-environments.md`.

## 2026-08-06 — Mobile chat was entirely dead: RTDB reads had no Firebase identity

**Task:** bug fix. **Apps:** backend, mobile, docs. **No migration.**
Every mobile RTDB listener failed `[database/permission-denied]`: the app never signed in to Firebase
at all — `@react-native-firebase/auth` was not installed — so all reads were `auth == null` against a
Locked-mode database. Unread badges, live message refresh **and** challenge-update signals were all
dead; only `getUnreadMessageCount` had an error callback, so it was the only one that showed.

Backend mints a custom token at `GET /api/auth/firebase-token`; mobile exchanges it and gates every
subscriber on `firebaseAuth.store.isSignedIn`. Rules committed at `database.rules.json`. Mechanism in
`features/chat.md` § *Authorizing the mobile RTDB reads*; the RTDB-rules `[UNKNOWN]` in
`firebase-setup.md` is resolved (now steps 6–8). **Three manual steps still block the fix** —
`known-issues.md` #23.

## 2026-08-05 — Pre-publish audit, then fixed both critical payment holes (#21, #22, #20)

**Task:** review → bug fix. **Apps:** backend, `packages/domain`, docs. **Migration `034`.**
A pre-publish sweep of auth, access control, money paths and docs found two **critical** holes:

- **#21 — the Stripe webhook was not signature-verified.** `STRIPE_WEBHOOK_SECRET` was loaded and
  never used. A forged `charge.succeeded` naming a challenge's `payment_intent` activated it free and
  injected an arbitrary `amount` into revenue. `express.raw` now precedes the global `express.json()`
  on that route and `constructWebhookEvent` verifies the exact bytes — **failing closed** (400 bad
  signature, 500 unset secret).
- **#22 — Apple receipts were replayable and unowned.** `verifyApplePayment` never checked `req.user`,
  and nothing bound a `transaction_id` to a challenge — replaying one receipt recorded nothing new
  (idempotent `createPayment`) yet still activated a second challenge. Now organizer-only (403) and
  409 on a transaction already used elsewhere.

That check needed a payment→challenge link, closing **#20**: migration `034` adds
`payments.challenge_id` (backfilled from `payment_intent`); both paths write it and
`getPaymentsByDateRange` attributes through it, not the Stripe-only join.

**Three docs asserted signature verification that never existed** (`api.md` ×2, `modules/backend.md`)
— almost certainly why it survived. Rest clean: codes single-use/expiring/scoped, gating correct,
deletion guarded, no committed secrets.

> **Deploy gate:** set `STRIPE_WEBHOOK_SECRET` on `backend-stage` and `backend-prod` **before**
> shipping, or every webhook 500s and no Stripe payment activates a challenge.
Verified: root `check` 7/7, `build` 5/5, `lint` 0 errors.

## 2026-08-05 — Apple IAP revenue restored to the dashboard (review #5, new #20)

**Task:** bug fix. **Apps:** backend, docs.

All six revenue aggregations filtered `type: 'charge.succeeded'`, but Apple purchases are recorded as
`apple_iap.purchase` / `apple_iap.upgrade` — so **every iOS sale was missing** from total, daily,
weekly, monthly, range, and the payments list. Ship iOS first and the dashboard reads zero. New
`REVENUE_PAYMENT_TYPES` (`constants/payment.ts`) drives all six; it is deliberately *not* the same
set as `PAYMENT_EVENT_TYPES` (Stripe writes several rows per purchase, so only `charge.succeeded`
counts or totals multiply) — reasoning in `features/challenge-payments.md`.
`getSucceededPaymentByPaymentIntentId` keeps its bare literal: it resolves one charge, not revenue.
Filed **#20** for the missing payment→challenge link on Apple rows.
Verified: root `check` 7/7, `build` 5/5, `lint` 0 errors.

## 2026-08-05 — Plan limits enforced server-side (review #2)

**Task:** bug fix. **Apps:** backend, mobile, docs.

`maxWeek` / `maxParticipants` were checked in five mobile screens and **nowhere** in the API, so a
Free challenge could be created with a 52-week duration and 50 players straight from the endpoint.
`checkPlanDuration` / `checkPlanCapacity` (`challengePlan.service.ts`) now gate `createChallenge`,
`createParticipants`, and `updateChallenge` — the last re-counts seats because a downgrade can leave
a challenge over the new plan's limit.

**Capacity counts participant rows, so the organizer takes a seat** (Free 3 = organizer + 2
invitees) — mobile's invite screen reserves one and now displays `n+1` in its counter;
`InviteModal` already counted rows correctly. Two adjacent fixes fell out: the `PaymentPlans` lookup
moved above `createBingoCards` so a rejected create no longer leaves orphan card rows, and the
organizer-push now uses a guaranteed array (`participants` is optional in Joi, so `participants.includes`
was a latent 500). `duration` is also constrained to an integer ≥ 1. Rules in `api.md`.
Verified: backend + mobile `tsc` 0, root `check` 7/7, `build` 5/5, `lint` 0 errors.

## 2026-08-05 — Closed the paid-plan bypass on `PATCH /api/challenge/:id` (review #1)

**Task:** bug fix. **Apps:** backend, mobile, docs.

`plan` was writable through the generic update — `PATCH {"plan":"pro"}` took Pro on a live **Free**
challenge for nothing, and on an **UNPAID** Premium it activated Pro against the original
Premium-priced intent (`getClientSecret` never reprices). Mobile's `PlanSelector` exposed it on every
challenge. New `services/challengePlan.service.ts` makes it a paid transition — 403 unless `UNPAID`,
400 for a Free target, 409 mid-settlement, else a repriced PaymentIntent + cancel of the old one;
mobile shows the picker only when unpaid. Rules in `api.md`, mechanism in
`features/challenge-payments.md`. `duration`/`maxWeek` deliberately left to review #2.
Verified: backend + mobile `tsc` 0, root `check` 7/7, `lint` 0 errors.

## 2026-08-05 — Backend notification duplication collapsed into two services; doc sync

**Task:** refactor. **Apps:** backend, docs.

Persist-a-`Message` → write-the-RTDB-stub → send-the-FCM-push was copy-pasted at **nine** sites, with
the weigh-in prompt as **eight** separate string literals free to drift apart; a second block
(`writeChallengeUpdateNotification` in a swallow-the-error try/catch) at **fifteen**. New
`services/systemMessage.service.ts` and `notification.service.notifyChallengeUpdated` own both —
**−394/+92 lines**, `challenge.controller` 650→586, `adminChallenge.controller` 420→336. Contracts in
`modules/backend.md`; the don't-hand-roll-this rule in `conventions.md` so it cannot grow back.

Deliberate behaviour change: sites that fired the stub/push **without awaiting** now await inside the
helper — those endpoints gain an FCM round-trip, but an unawaited rejection was a latent crash risk
(Node exits on unhandled rejection) and failures are now logged, not dropped. Also: dropped a stray
`console.log` in `pointCalculator`, renamed `routes/auth.routes.ts` → `auth.route.ts`.

**Doc sync**, source-verified: migrations `30`→**33** (`backend.md`, `data-model.md`);
`known-issues.md` §7 re-measured — the mobile list held **5 of 19** real violations; `errorHandler`'s
5xx logging promoted into `backend.md` before compressing the entry that carried it; `README.md`
tsconfig consumers + mobile typecheck status; `chat.md`'s stub-writer list 4 entry points → 2.

Verified: root `check` 7/7, `build` 5/5, backend `lint` 0 errors (13 pre-existing `any` warnings).

## 2026-08-05 — Mobile typecheck clean and CI-enforced (#1); fixed a live edit-flow bug

**Task:** bug fix. **Apps:** mobile, CI, docs.

All 7 tolerated errors cleared, so `cd apps/mobile && npx tsc --noEmit` reports **0** and
`mobile.yml`'s `validate` job now runs it — mobile sits outside the root Turbo `check` fan-out, so
nothing else was enforcing its types.

One was **not** a typing nit: `StartingDaySelector` required `startImmediately`, which
`EditChallengeForm` never passed — so the edit sheet showed a challenge starting *today* as
scheduled. The prop now derives itself from `startingDayOfWeek`; rationale in `modules/mobile.md`.
The rest were mechanical, but note `COLORS.primary.main` → `primary.green` is **a visual choice
worth eyeballing on device**.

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
