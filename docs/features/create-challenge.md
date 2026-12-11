# Feature: Create challenge (organizer wizard)

The multi-step flow where an organizer configures and creates a challenge: choose category/title/
duration/board size/start day, pick a plan, set up the week-1 bingo board, invite participants, and
(for paid plans) pay. One backend endpoint (`POST /api/challenge`) persists everything atomically.

## Mobile wizard (`CreateChallengeNavigator`)
Steps, each backed by `store/create.store.ts` (`useCreateStore`):
1. **`ChoosePlan`** — Free / Premium / Pro (`PriceCard`, from `plans.store`). It is the navigator's
   initial route and calls `reset()` on mount.
2. **`DefineChallenge`** — category (`CategorySelector`), title, duration (`DurationSelector`),
   starting day (`StartingDaySelector`), board size (`BoardLayout`).
   - **Pro hint.** When the selected category has `is_premium` (Weight Loss) and the plan is not
     Pro, a purple box under the category explains what Pro adds ("Make weight loss part of your
     challenge!"), offers a **Switch to Pro** link and ends with "Or continue with *<plan name>*
     without weight tracking." — the name comes from `getPlanById`, because the box also shows on
     the Free plan. The link runs `handleBack`, the same as the header's back arrow: it navigates
     to `ChoosePlan`, which is still mounted below in the stack, so its `reset()` does not run and
     the category, title and other fields are kept in `create.store` for when the host picks Pro
     and returns. It does not change the plan itself, so the host sees the Pro price before
     choosing it.
3. **`CardSetup`** — fill the week-1 board with default + custom cards up to `card_size` (see
   `docs/features/bingo-board.md`). Tiles come from `toSetupCards`, one per task name. On the
   **Free** plan the host's own saved custom cards are left out of the tiles, matching the hidden
   *Add Custom Task* button — a saved custom card is sent by id in `default_cards`, which the
   backend's Free-plan gate (it only looks at `custom_cards`) would not catch.
4. **`InviteParticipants`** — participant emails. "Publish & Send Invites" creates the challenge
   once and keeps it in a ref; the emails sent with it are held in `invitedEmails`. Coming back from
   `PayChallenge` and publishing again does not create a second challenge: any email added since is
   sent through `inviteParticipants` (`POST /api/challenge/:id/participant`) and added to
   `invitedEmails`, then the screen moves on with the same challenge. An already-invited player has
   no remove button, because their invitation has gone out.
5. **`PayChallenge`** — Free creates immediately; paid plans pay first (Stripe / Apple IAP), then
   create (see `docs/features/challenge-payments.md`).

### Wizard state (`create.store.ts`)
`plan`, `title`, `isOrganizerParticipant`, `duration` (default 1), `cardSize` (default 24),
`categoryId`, `startingDayOfWeek` (default = **today in `Australia/Sydney`** via `moment-timezone`),
`startImmediately` (default true), `bingoCards[]`, `participants[]`, plus `loading`/`error`.
- `setStartingDayOfWeek` also recomputes `startImmediately = (day === Sydney today)` — choosing today's
  weekday means "start now".
- `reset()` clears the wizard (also called on logout via `useAuth`).

## Backend create (`controllers/challenge.controller.ts → createChallenge`, `POST /api/challenge`)
Request body: `{ category_id, title, plan, card_size, duration, starting_day_of_week, default_cards,
custom_cards, participants, start_immediately }`. Flow (full detail in `docs/modules/backend.md`):
1. **Plan gate:** custom cards are rejected on the **Free** plan (403).
2. Creates any **custom `BingoCard`s** for the category (`title` → `name`, `color`, and
   `font_color` / `font_name` when sent; `createBingoTask` does the same for later weeks).
3. Generates an `invitation_code`; validates the category + resolves the `PaymentPlans` entry.
4. **Paid plans:** creates a Stripe **PaymentIntent** (returns its `client_secret`).
5. **Status:** Free → `ACTIVE` if it starts today else `PENDING`; paid → `UNPAID` (activated later by
   payment — see `docs/features/challenge-payments.md`).
6. Persists the challenge (`start_immediately` forces `starting_day_of_week = today`).
7. Adds the organizer to `participants` if absent; **emails** the others; creates participant rows
   (organizer `JOINED`, invitees `PENDING`).
8. Builds the **week-1 `BingoTask`** by shuffling `default_cards` + expanded custom-card ids; status is
   `InProgress` (if active) / `Ready` (filled) / `NotReady`.
9. For a category with `tracks_weight = true` on an active Pro challenge, posts the "log your
   weight" system message + notification.
10. Responds `201` with the challenge + `client_secret` (paid) for the client to complete payment.

## Related flows
- **Join / reject** (invitee side): `getChallengeByInvitationCode`, `joinChallenge`, `rejectChallenge`
  (`POST /api/challenge/invitation/{join,reject}`) — the join-challenge navigator (`Join`, `InviteCode`,
  `ScanQRCode`). A participant row flips `PENDING → JOINED`.
- **Edit / finish / upgrade:** `updateChallenge`, `finishChallenge`, `upgradeChallengeToPro` +
  `confirmChallengePlanUpgrade` (organizer-only via `requireParticipantRole([ORGANIZER])`).
  Editing `plan` is only possible while the challenge is `UNPAID`, and reprices the payment intent —
  mobile's `EditChallengeForm` therefore renders the `PlanSelector` only when
  `status === 'unpaid'` and shows a read-only plan field otherwise. See
  `docs/features/challenge-payments.md`.
- **Ending a challenge early** (`screens/play-challenge/Settings.tsx`). The red-outlined *End
  Challenge* button shows to the organizer of any challenge that is neither `unpaid` nor already
  finished. Tapping it only sets `showEndModal`; nothing is sent until the host confirms in the
  pop-up — `BingoCompletionConfirmationModal` with `destructive`, titled "End this challenge?",
  body "This will end the challenge for all Players. / If you simply wish to stop participating, you
  can leave the challenge running without you.", buttons *Cancel* (on top; also tap-outside and
  Android back) and a red *End Challenge*. `destructive` is what turns that shared modal's title
  dark instead of green, its confirm button `COLORS.primary.red`, and puts cancel above confirm
  (`column-reverse`). It is a custom modal, not `Alert.alert`, because Android does not colour a
  native alert button red. Confirming runs `handleEndChallenge`: close the modal, `finishChallenge`
  (`POST /api/challenge/:id/finish`), merge the response into `activeChallenges`, reselect.
  - **What ending does.** `finishChallenge` (`controllers/challenge.controller.ts`), in order:
    (1) if the challenge has an `InProgress` bingo task (`getCurrentBingoTask` — only an `ACTIVE`
    challenge does), score it with `calculatePointsForBingoTask` and mark it `Finished`; (2) set the
    status straight to `FINISH` (no `FINISHING` grace period); (3) send the challenge-updated RTDB
    notification; (4) if the challenge was `ACTIVE` or `INACTIVE`, post the challenge-completion
    system message (`sendChallengeCompletionMessage`). Nothing is deleted: participants, progress,
    points, awards, measures and chat stay as they are.
  - **Why that order.** Scoring runs first and throws on failure, so a scoring error returns 500
    with the challenge still live; the host can tap again, and `calculatePointsForBingoTask`'s
    `points_earned > 0` guard keeps a retry from double-crediting anyone already scored.
  - **Why the message is conditional.** A `PENDING` challenge never started, so "amazing effort
    everyone" would be untrue; a `FINISHING` one already received the message from
    `advanceToNextWeek`.
  - **What stays reachable.** `getMyChallenges` returns challenges in every status, and mobile files
    `finish` / `finishing` under **View Completed** for the host and for every joined player. Opening
    one gives the usual play screens read-only: board ("This week has now closed"), leaderboard,
    weigh-in history, chat without a composer, settings without actions.
  - **The week in play is scored as it stands.** Players who had completed Bingo get their points
    (the earliest completer so far is the Bingo Winner), weight-loss points use the weigh-ins logged
    so far, and the streak bonus applies as in any week. A player part-way through the board gets
    nothing for that week. Earlier weeks keep their points.
  - There is no "leave challenge" action for a host; "leave the challenge running without you"
    means simply not playing.

## Edge cases
- **Custom cards on Free** → 403; enforce the plan gate before board setup in the UI too.
- **`start_immediately`** overrides `starting_day_of_week` to today (server-side), so an "active today"
  challenge begins scoring on its start weekday (see `pointCalculator`, `docs/features/bingo-board.md`).
- **Paid challenge stays `UNPAID`** until Stripe webhook / Apple verify runs
  `activateChallengeAfterPayment`; the board sits `Ready`/`NotReady` until then.
- **Board must equal `card_size`** to be `Ready` (CardSetup enforces the cap).
- **Plan limits** (max weeks / participants) come from `PaymentPlans` in `@healthbingo/domain` and are
  enforced **server-side** since 2026-08-05 (`services/challengePlan.service.ts`) — previously only the
  mobile UI checked them. **The organizer occupies a seat:** `maxParticipants` caps participant *rows*,
  and the backend always creates an organizer row, so Free (3) = organizer + 2 invitees. Mobile's
  invite screen therefore reserves one seat (`maxParticipants - 1` invitees) and displays
  `participants.length + 1` in the `Players (n/max)` counter; the in-challenge `InviteModal` already
  counted rows and needed no change.
- **Invitation email failures are non-fatal** — creation proceeds; the code still works for manual join.

## Implementation files
- Backend: `controllers/challenge.controller.ts` (`createChallenge` + join/reject/update/finish/upgrade),
  `services/database.service/{challenge,participants,bingoTask,bingoCard,challengeCategory}.service.ts`,
  `services/{stripe,email,firebase,notification}.service.ts`, `utils/random.ts` (`generateCode`,
  `shuffleArray`), `routes/challenge.route/index.ts`, `schemas/challenge.schema.ts`, domain
  `challenge.ts` / `plan.ts`.
- Mobile: `store/create.store.ts`, `services/challenge.service.ts` (`createChallenge`,
  `getChallengeCategories`, `getAllBingoCards`, join/reject), `screens/create-challenge/*`
  (`DefineChallenge`, `ChoosePlan`, `CardSetup`, `InviteParticipants`, `PayChallenge`),
  `components/challenge/*` (field controls), `components/create-challenge/{Header,Footer,PriceCard}.tsx`.

## Config
Inherits payments config (Stripe + Apple IAP — `docs/features/challenge-payments.md`), SMTP for
invitation emails, and Firebase for the weight-loss prompt. No create-specific env.
