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
   notification (`firebaseService.writeChallengeUpdateNotification`) so clients refresh.

Mobile (`hooks/useBoardSetup.ts`): `handleSaveTaskSetup` splits the working set into repeated default
card ids + custom card payloads and calls `updateBingoTasks`; `handleAddCustomCard` caps new cards to
the remaining spots (`card_size - currentTotal`); `handleResetTaskSetup` clears counts + drops custom
cards. `useBingoData` (setup mode) loads the category catalogue and overlays current per-card counts.
`shouldShowTutorial` gates the host "what's next" overlay (organizer + not-yet-completed, via
`hostTutorial.store`).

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

## Implementation files
- Backend: `controllers/progress.controller.ts` (`startProgress`, `actionProgress`, `getProgress`),
  `controllers/bingoTask.controller.ts` (`addBingoTask`, `showBingoTask`),
  `services/database.service/{progress,bingoTask,bingoCard}.service.ts`, `jobs/pointCalculator.ts`,
  `jobs/advanceToNextWeek.ts`, `utils/{awards,random,ranking}.ts`,
  `routes/challenge.route/{progress,bingoTask}.route.ts`, `schemas/{progress,bingoTask}.schema.ts`,
  domain `bingoTask.ts` / `progress.ts` / `bingoCard.ts` / `awards.ts`.
- Mobile: `hooks/useBingoData.ts`, `hooks/useBingoProgress.ts`, `hooks/useBoardSetup.ts`,
  `services/progress.service.ts`, `services/bingocard.service.ts`, `services/sound.service.ts`,
  `screens/play-challenge/Bingo.tsx`, `components/common/{BingoBoard,BingoCard}.tsx`,
  `components/play-challenge/{AddCustomCardModal,SetupModeActions,BoardReadyBanner,WeekTabBar}.tsx`.

## Config
No feature-specific env. Depends on the shared backend DB, Firebase RTDB (board-ready + completion
signals) and FCM (completion push). Sounds require the Android `res/raw/` assets (see
`docs/modules/mobile.md`).
