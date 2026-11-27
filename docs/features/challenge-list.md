# Challenge List (mobile dashboard)

The home tab after sign-in: the user's challenges as cards, split into an **Active** view (default)
and a **Completed** view toggled from the header. Identical on iOS and Android.

## Behaviour

- **Active view** lists challenges whose backend status is `active`, `pending`, `unpaid` or
  `inactive` (filter in `store/challenges.store.ts` `fetchChallenges`). With none, `EmptyChallenges`
  (`mode="active"`) is shown instead; otherwise "Join a Challenge" / "Host a Challenge" buttons sit
  above the scrolling card list.
- **Status pill** (top right of each card) is the backend status upper-cased, with one exception:
  **`pending` displays as `UPCOMING`**. "Pending" read as "awaiting approval"; the status means the
  challenge is scheduled and has not started. This is display-only — the API value, the store filter
  and every `status === 'pending'` check are unchanged. (`ParticipantManagement`'s "Pending Players"
  is a different concept — a participant's join status — and keeps its wording.)
- **Role chip** (right of the "Week x of y" row): **Hosting** (star icon, navy on a navy tint) when
  `challenge.is_organizer`, otherwise **Playing** (person icon, green on a green tint). The Completed
  view's cards carry the past-tense equivalent, a `Hosted` / `Joined` badge.
- **Upcoming cards** also show a "Starts in:" countdown to the next occurrence of
  `starting_day_of_week`; when it reaches zero the list is silently refetched.
- **Who can open a card.** A host can open their challenge in any status. A player can open it only
  once it is `active`; before that the card does not respond to taps.
- **No greying of upcoming cards.** A player's upcoming card renders at full brightness on a white
  background, same as a hosted one — the client found the dimmed card looked broken/unavailable. It
  is still not tappable. A player's non-openable card in any *other* status (`unpaid`, `inactive`)
  keeps the 50% dim.
- **Auto-resume.** On first arrival after launch, if the persisted `lastChallengeId` matches an active
  challenge, the screen navigates straight into it; otherwise it clears the stored id. A module-level
  `hasAutoNavigated` flag makes this happen once per app run.
- **Unread chat count** per challenge is shown as a badge on the card's top-right corner.

## Implementation

### `apps/mobile/src/screens/dashboard/ChallengesList.tsx`
Owns the Active/Completed toggle (`activeTab` state), the fetch on mount, the auto-resume effect, and
the completed-card renderer (`renderCompletedCard`, inline). For each active challenge it renders a
`ChallengeCard`, passing `isOrganizer={ch.is_organizer}` (drives the role chip) and
`disabled={!ch.is_organizer && ch.status !== 'active'}` (the open rule above). Card press stores
`lastChallengeId`, selects the challenge in `useChallengesStore`, and navigates to
`SCREEN_NAMES.PLAY_CHALLENGE`.

### `apps/mobile/src/components/dashboard/ChallengeCard.tsx`
Presentational card; only used by `ChallengesList`.

**Imports.** `MaterialIcons` (`react-native-vector-icons`) for the role-chip icon; `Label` for the
status pill; `Badge` for the unread count; `CountdownTimer` + `getNextOccurrenceOfDay`
(`utils/date.utils`) for the upcoming countdown; `useChallengesStore` for the refetch on countdown
completion; `COLORS` / `FONTS` from `theme`.

**Derived values.**
- `percent` — `progress` clamped to 0..1 for the progress bar width.
- `statusLabel` — `'UPCOMING'` when `status === 'pending'`, else `status.toUpperCase()`. The single
  place the rename happens.
- `roleColor` — `COLORS.primary.blue` for a host, `COLORS.primary.green` for a player; used for both
  the chip icon and text.

**Logic.**
- `getStatusBadge` — the 8pt dot left of the title: green `active`, orange `pending`, red `unpaid`,
  purple `finishing`, none otherwise.
- `getStatusText` — for `pending` with a `startingDayOfWeek`, a compact `CountdownTimer` whose
  `onComplete` calls `fetchChallenges(true)` (silent refetch, so the card flips to active without a
  loading screen).
- The root `TouchableOpacity` takes `disabled` straight through — that is what blocks the tap. The dim
  is a separate style, `styles.dimmed`, applied only when `disabled && status !== 'pending'`; keeping
  the two apart is what lets an upcoming card be un-openable yet look normal.
- The card background is always white. `isOrganizer` used to pick white vs grey backgrounds, but the
  screen passed `true` for every card, so the grey variant was dead; `isOrganizer` now only selects
  the role chip.
- A `finishing` card appends a banner: "Your {title} will move to Completed soon."
