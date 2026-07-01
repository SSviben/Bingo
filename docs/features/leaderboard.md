# Feature: Leaderboard

Ranks participants within a challenge, on two axes — **points** (bingo/badge points) or **weight**
(percentage weight loss, Pro weight-loss challenges) — and along two time scopes: the **overall
challenge** and the **selected week**.

## Endpoint
`GET /api/challenge/:challenge_id/leaderboard/:week_number/:measure_type`
(`controllers/leaderboard.controller.ts → getLeaderboard`, `authMiddleware`).
- `measure_type` ∈ `points | weight`; `week_number` must be ≥ 1.
- Returns `{ challengeLeaderboard, weekLeaderboard (top 3), challenge }` where
  `challenge.is_weight_loss_challenge` is derived by comparing `category_id` to a **hardcoded
  weight-loss category UUID** (the same magic value used in `createChallenge` — flagged in
  `docs/modules/backend.md`; a candidate to extract to a constant).

## Points mode
- **`challengeLeaderboard` (cumulative):** all `JOINED` participants sorted by `participant.points`
  descending — the running total maintained by the weekly `pointCalculator` job (see
  `docs/features/bingo-board.md`).
- **`weekLeaderboard` (that week, top 3):** the week's `Progress` rows sorted by `points_earned` desc,
  tie-broken by **earliest `completion_date`**, then by **most completed cells** (`current_progress`
  entries that are neither `mark` nor `unmark`). Sliced to the top 3.

## Weight mode (Pro weight-loss challenges)
- **`challengeLeaderboard`:** per user (with more than one weight measure), computes total
  **percentage loss** from first→last weigh-in — `loss = (firstWeight − lastWeight) / firstWeight × 100`,
  rounded to 1 decimal — sorted by `loss` descending.
- **`weekLeaderboard`:** the single `Progress` holding that week's `HIGHEST_WEIGHTLOSS` award, annotated
  with the week's computed loss. (Note: the week loss is computed as
  `−((prev − curr) / prev) × 100`, a signed value — a quirk worth confirming before relying on its
  sign.)

Profile images on all entries are resolved to presigned S3 URLs (`resolveUserProfileImage`) when the
stored value is an S3 key.

## Ranking helper (`utils/ranking.ts`)
`buildTopRanking(ranking, user_id, topCount=3)` returns the top-N plus the current user's own row when
they fall outside the top-N — the "top 3 + you" pattern. (General helper; the leaderboard controller
currently builds/slices its lists inline.)

## Client (mobile)
- `hooks/useLeaderboard.ts` — `fetchLeaderboard(weekNumber, measureType='points')` calls the endpoint
  and stores `weekLeaderboardData` + `challengeLeaderboardData` (mapped to camelCase user shapes) plus
  `isWeightLossChallenge`. Clears data on error.
- `services/challenge.service.getLeaderboard(challengeId, weekNumber, measureType)`.
- UI: `screens/play-challenge/Leaderboard.tsx`, `components/play-challenge/{LeaderboardCard,BadgesPointsSection}.tsx`,
  `components/play-challenge/WeekTabBar.tsx` (week selector).

## Edge cases
- **Missing/invalid params** (`week_number < 1`, no challenge/measure_type) → 400; missing challenge →
  404; missing bingo task for the week → 404.
- **Weight axis only meaningful for Pro weight-loss challenges** — non-weight-loss challenges surface
  only the points axis; `is_weight_loss_challenge` gates the UI toggle.
- **Fewer than 2 weigh-ins** ⇒ a user is excluded from the weight `challengeLeaderboard` (no loss to
  compute).
- **`weekLeaderboard` is capped at top 3**; `challengeLeaderboard` is the full ranked list.

## Implementation files
- Backend: `controllers/leaderboard.controller.ts`, `utils/ranking.ts`,
  `services/database.service/{participants,progress,measure,bingoTask}.service.ts`,
  `services/s3.service.ts` (image presign), `routes/challenge.route/index.ts` (route registration),
  domain `awards.ts` (`AwardTypes.HIGHEST_WEIGHTLOSS`).
- Mobile: `hooks/useLeaderboard.ts`, `services/challenge.service.ts` (`getLeaderboard`),
  `screens/play-challenge/Leaderboard.tsx`, `components/play-challenge/{LeaderboardCard,BadgesPointsSection,WeekTabBar}.tsx`.

## Config
No feature-specific env. Points come from the `pointCalculator` job; weight loss from logged measures.
See `docs/features/bingo-board.md` for scoring and `docs/data-model.md` for `Measure`/`Progress`.
