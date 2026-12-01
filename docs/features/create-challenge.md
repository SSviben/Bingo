# Feature: Create challenge (organizer wizard)

The multi-step flow where an organizer configures and creates a challenge: choose category/title/
duration/board size/start day, pick a plan, set up the week-1 bingo board, invite participants, and
(for paid plans) pay. One backend endpoint (`POST /api/challenge`) persists everything atomically.

## Mobile wizard (`CreateChallengeNavigator`)
Steps, each backed by `store/create.store.ts` (`useCreateStore`):
1. **`DefineChallenge`** — title, category (`CategorySelector`), duration (`DurationSelector`), board
   size (`BoardLayout`), starting day (`StartingDaySelector`).
2. **`ChoosePlan`** — Free / Premium / Pro (`PriceCard`, from `plans.store`).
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
