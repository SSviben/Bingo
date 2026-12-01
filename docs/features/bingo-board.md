# Feature: Bingo board & gameplay

The core loop: each week a challenge has a **bingo board** of healthy-habit task cards; participants
mark/check cells as they complete tasks, completing the board earns badges + points, and a daily job
scores the week. Organizers set up each week's board.

## Data model

- **`BingoTask`** = one **week's board** for a challenge. `card_ids: string[]` is the ordered,
  shuffled list of card ids that fill the grid (length should equal the challenge `card_size` =
  16/20/24). `week_number`, `challenge_id`, `status` ∈ `NotReady | Ready | InProgress | Finished`.
- **`Progress`** = one **participant's play** of one `BingoTask`. `current_progress: string[]` is
  **parallel to `card_ids`**; each entry is `'unmark'`, `'mark'`, or an **ISO-timestamp string** (the
  moment that cell was "checked"/completed). Plus `completion_date`, `points_earned`, `awards[]`.
- The **cards** themselves are `BingoCard` templates (default catalogue or custom, per challenge).

**Cell status encoding** (both server + client rely on it): `'mark'`/`'unmark'` are literal; anything
`Date.parse`-able is a completed `'check'`; otherwise treated as `'unmark'`.

## Board setup (organizer)
`bingoTask.controller.ts → addBingoTask` (`.../bingo-task/:week_number`):
1. Creates any custom `BingoCard`s for the challenge's category.
2. Expands custom cards by their `count`, concatenates with `default_cards`, and **shuffles**
   (`utils/random.shuffleArray`) into `card_ids`.
3. Creates or updates the week's `BingoTask`. **Status = `Ready` iff `card_ids.length === card_size`**,
   else `NotReady`.
4. On the transition **into `Ready`** (new, or previously not-ready), writes a challenge-update RTDB
   notification (`notification.service.notifyChallengeUpdated`) so clients refresh.

Mobile (`hooks/useBoardSetup.ts`): `handleSaveTaskSetup` splits the working set into repeated default
card ids + custom card payloads and calls `updateBingoTasks`; `handleAddCustomCard` caps new cards to
the remaining spots (`card_size - currentTotal`); `handleResetTaskSetup` clears counts + drops custom
cards. `useBingoData` (setup mode) loads the category catalogue and overlays current per-card counts
with `toSetupCards` (below).
`shouldShowTutorial` gates the host "what's next" overlay (organizer + not-yet-completed, via
`hostTutorial.store`).

**One tile per task (`utils/setup-cards.ts`).** `GET /api/bingo-card?category_id=` returns every
default card of the category plus every custom card **the signed-in user created in that category** —
custom cards belong to a creator and a category, not to a challenge, so a host sees their custom
tasks from all their challenges of that category. Several rows can carry the same name (rows created
before 2026-12-01, when reusing a custom tile in a new challenge created a fresh row each time; or two
default cards an admin named alike). Both selection screens — Card Setup in the create flow and setup
mode on the play screen — therefore build their tiles through the same helpers:
- `toSetupCards(catalogue, cardIds = [])` groups the catalogue by name (trimmed, case-insensitive) and
  returns **one tile per name**, in first-appearance order. Each row's count is its number of
  occurrences in `cardIds` (the saved board); the tile's `count` is the group's sum. The tile takes
  its id and appearance from the group's preferred row: highest count on the saved board, then a
  default card over a custom one, then lowest id (so the choice is stable between loads). It also
  applies the font defaults (`COLORS.primary.black`, `Poppins-Regular`) and `type: 'default'`.
- `addSetupCard(cards, newCard)` is how *Add Custom Task* enters the working set: a name that already
  has a tile adds the new count to that tile (the colour and font picked in the modal are dropped);
  only a new name appends a `custom-<timestamp>` tile.
- `isUnsavedCustomCard(card)` — id starts with `custom-`. Only these are sent as `custom_cards` (which
  the backend turns into new `BingoCard` rows); every other tile, including a saved custom card, is
  sent by id in `default_cards`. Both save paths use it: `handleSaveTaskSetup` and the create flow's
  `InviteParticipants`.

Consequences: a board saved before the merge that used two same-name rows shows one tile with the
combined count and is not rewritten until the host saves again, at which point all of that task's
cells take the preferred row's id. Play mode is untouched — it renders `card_ids` one cell each.
Duplicate rows stay in `bingo_cards`; nothing deletes them, since saved boards reference their ids.

**Setup buttons.** `SetupModeActions` always shows *Add Custom Task* and *Reset Tasks*; *Save Tasks*
is shown only while `canSave` is true, so a board that is already saved does not invite a second
save. `useBoardSetup` derives `canSave = weekStatus !== 'ready' || setupBoardKey(bingoCardsData) !==
savedBoardKey`:
- `setupBoardKey` (`utils/setup-cards.ts`) reduces a working set to a string of `id:count` pairs for
  every card with `count > 0`, sorted, so two sets with the same selection give the same key
  whatever their order and whatever zero-count cards they carry.
- `savedBoardKey` is state in `useBingoData`, set from the freshly loaded cards each time setup data
  is fetched (`getData` and `refreshDataSilent`) — i.e. it is the key of what the server holds.
- `weekStatus` is `useBingoData`'s `currentWeekStatus`. A week that is not `ready` (no board yet, or
  a partly filled `not_ready` one) always shows *Save Tasks*, because that board is not finished.

The resulting flow on a `ready` board: only *Reset Tasks* shows → reset zeroes the counts, the key
no longer matches, *Save Tasks* appears → saving refetches, the keys match again, it hides. Nothing
else can change a full board (a tap is ignored at `card_size`, and a custom card added to a full
board gets `count` 0), so reset is the only way back to *Save Tasks*. The "card full" modal's own
save button is independent of `canSave`.

## Playing (participant)
- **Start:** `progress.controller.ts → startProgress` (`POST .../progress`) creates a `Progress` with
  `current_progress` = all `'unmark'` (length = `card_ids.length`).
- **Act on a cell:** `actionProgress` (`PATCH .../progress/:card_number/:action`), `action` ∈
  `mark | unmark | check`:
  - `mark`/`unmark` set that literal; `check` writes `new Date().toISOString()`.
  - **Board completion:** if **every** cell is non-`mark`/`unmark` (i.e. all checked/timestamped),
    sets `completion_date = now` and posts a **"{name} completed Bingo! 🎉"** system message + push
    (see `docs/features/chat.md`). If not all checked, `completion_date` is reset to `null`.
  - Guards: rejects an invalid card index, an unknown action, and any action once `completion_date`
    is already set ("Bingo already completed").
- **Read:** `getProgress` (`GET .../progress?week=`) returns the progress merged with the week's
  `card_ids` + resolved `bingoCards` (defaults to the current week when `week` is omitted).

Mobile (`hooks/useBingoProgress.ts` + `useBingoData.ts`):
- `handleClick` in play mode calls `updateProgress` and re-decodes cell statuses. A `check` that would
  make **all** cards checked first pops a **confirmation modal**; `handleConfirmCompletion` then
  commits, plays the complete-card sound, and shows the **celebration modal** (rolls back on error).
- **Past weeks are read-only** (`selectedWeek < currentWeek` short-circuits).
- In setup mode `handleClick` increments card counts up to `card_size`, showing a "card full" modal at
  the cap.

## Scoring (weekly job)
`jobs/pointCalculator.ts` runs daily (`Australia/Sydney`) for **ACTIVE** challenges whose
`starting_day_of_week` is **today**, over the current `BingoTask`. Per participant it sums:
- **Bingo completion:** first completer **+3** (`BINGO_WINNER` + `BINGO_COMPLETE`); other completers
  **+1** (`BINGO_COMPLETE`).
- **Weight loss** (Pro only): top %-loser **+3** (`HIGHEST_WEIGHTLOSS` + `WEIGHTLOSS_ANY`); other
  losers **+1** (`WEIGHTLOSS_ANY`).
- **Streak:** **+1** (`STREAK_POINTS`) if the participant earned any award the previous week.

It writes `participant.points` and `progress.awards`. Full detail (and the note that point values are
hardcoded 3/1 rather than summed from the domain `AwardPoints` map) is in `docs/modules/backend.md`.
Award definitions/points live in `@healthbingo/domain` `awards.ts`; the leaderboard ranks on
`participant.points` (`controllers/leaderboard.controller.ts`, `utils/ranking.ts`).

## Board status lifecycle
`NotReady` (fewer cards than `card_size`) → `Ready` (filled to `card_size`) → `InProgress` (challenge
active + week started; set at create for an immediately-active challenge) → `Finished`. Week
advancement is handled by `jobs/advanceToNextWeek.ts`.

## Edge cases
- **`mark` vs `check`:** `mark` is a visual toggle; only a `check` (timestamp) counts toward
  completion. Whole-board completion requires **all** cells checked.
- **Un-checking after completion draft:** reverting a cell to `mark`/`unmark` clears
  `completion_date` back to `null` (unless already finalized).
- **Ready requires exact fill:** a board with the wrong number of cards stays `NotReady`.
- **`current_progress` is index-parallel to `card_ids`** — reordering `card_ids` would desync existing
  progress; the board is shuffled once at setup.
- **Welcome modal:** first visit to the current week with no progress shows a welcome modal instead of
  a board (mobile `useBingoData`).

## Board sizing (mobile)
The board is a 4-column grid shared by Card Setup (create flow), the play screen and its setup mode.
It **sizes itself to the width it is given** — never assume a fixed card size.

- `BingoCard.tsx` exports `BINGO_CARD_SIZE` (80), the design size and the upper limit, and takes an
  optional `size` prop (default `BINGO_CARD_SIZE`, which is what `AddCustomCardModal`'s preview
  gets). The square's width/height come from `size`; the task text scales with it
  (`textSize`: 13/18pt font/line-height at 80, proportionally smaller below, floored at 10/13) so
  long task names still fit a smaller square.
- `BingoBoard.tsx` constants: `COLUMNS` 4, `COLUMN_GAP` 12, `BOARD_PADDING` 12, `BOARD_CHROME`
  (padding both sides + the three gaps = 60) and `MAX_BOARD_WIDTH` (4 × 80 + 60 = 380).
- The board container is `width: '100%'` with `maxWidth: MAX_BOARD_WIDTH`, so on a wide screen it is
  the same 380dp board as before, and on a narrow one it takes whatever its parent offers.
- `cardSizeFor(boardWidth)` = `min(80, floor((min(boardWidth, 380) − 60) / 4))`. `boardWidth` is
  state set from the container's `onLayout`; before the first layout it falls back to the window
  width (`useWindowDimensions`), which is exact on the play screen (no side padding) and at most one
  frame too large on Card Setup. The size is passed down through `BingoRow` to every `BingoCard` and
  to the empty placeholders that pad a short last row.

Why: until 2026-11-26 cards were a hard-coded 80dp, making the board 380dp regardless of screen. Card
Setup wraps it in 24dp side padding, so it needed a 428dp-wide screen; on anything narrower the
centred board overflowed **both** edges. On ~390–412dp phones the overflow hid inside the board's own
padding; on a Samsung A05 (384dp) it cut the first digits off "X of 20 tasks selected" and the right
edge off the last column. The play screen had the same overflow below 380dp. Worked examples: A05
Card Setup → 336dp board, 69dp cards; a 360dp phone → 312dp board, 63dp cards.

## Implementation files
- Backend: `controllers/progress.controller.ts` (`startProgress`, `actionProgress`, `getProgress`),
  `controllers/bingoTask.controller.ts` (`addBingoTask`, `showBingoTask`),
  `services/database.service/{progress,bingoTask,bingoCard}.service.ts`, `jobs/pointCalculator.ts`,
  `jobs/advanceToNextWeek.ts`, `utils/{awards,random,ranking}.ts`,
  `routes/challenge.route/{progress,bingoTask}.route.ts`, `schemas/{progress,bingoTask}.schema.ts`,
  domain `bingoTask.ts` / `progress.ts` / `bingoCard.ts` / `awards.ts`.
- Mobile: `hooks/useBingoData.ts`, `hooks/useBingoProgress.ts`, `hooks/useBoardSetup.ts`,
  `utils/setup-cards.ts`, `screens/create-challenge/{CardSetup,InviteParticipants}.tsx`,
  `services/progress.service.ts`, `services/bingocard.service.ts`, `services/sound.service.ts`,
  `screens/play-challenge/Bingo.tsx`, `components/common/{BingoBoard,BingoCard}.tsx`,
  `components/play-challenge/{AddCustomCardModal,SetupModeActions,BoardReadyBanner,WeekTabBar}.tsx`.

## Config
No feature-specific env. Depends on the shared backend DB, Firebase RTDB (board-ready + completion
signals) and FCM (completion push). Sounds require the Android `res/raw/` assets (see
`docs/modules/mobile.md`).
