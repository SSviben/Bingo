# Feature: Challenge chat

In-challenge group chat (Premium/Pro challenges). Text + image messages, realtime delivery, per-
challenge unread badges, and background push. Uses a **dual-channel** design: message **content** is
persisted in Postgres and read over REST; Firebase RTDB carries only a lightweight **"new message"
signal**; FCM delivers the background push.

## Architecture (why three channels)

| Channel | Carries | Store |
|---|---|---|
| **REST** (`/api/challenge/:id/message`) | Full messages: text, image (presigned S3 URL), sender profile, pagination | Postgres `Message` model (source of truth) |
| **Firebase RTDB** (`challenges/{id}/messages/{msgId}`) | A **stub only**: `{id, challenge_id, sent_by, sent_time, timestamp}` — **no content** | Realtime DB |
| **FCM** | Push notification (title/body) for background/killed app | — |

**Rationale / privacy:** message text never goes through RTDB — the stub is just a change signal, so
clients know *when* to re-fetch but the content stays behind the authenticated REST API.

## Authorizing the mobile RTDB reads

The backend writes stubs with the **Admin SDK, which bypasses security rules**. The mobile client
reads the same paths **directly** and is fully subject to them — and the app's own JWT is meaningless
to Firebase. Without a Firebase identity every mobile listener is rejected with
`[database/permission-denied]`, which kills *all three* subscriptions at once (unread badges, live
message refresh, challenge-update signals), not just the one that happens to log.

**The exchange** (added 2026-08-06):
1. `GET /api/auth/firebase-token` (JWT-protected) → `firebaseService.createCustomToken(user.id)`.
   The Firebase uid **is** the HealthBingo `user.id`.
2. Mobile `services/firebase-auth.service.signInToFirebase(userId)` fetches that token and calls
   `signInWithCustomToken`. It short-circuits when `auth().currentUser?.uid` already equals `userId`,
   so an account switch re-signs but a warm start does not.
3. `hooks/useFirebaseAuth` drives it from `App.tsx` — signing in when the auth store holds a token +
   user, signing out otherwise — and publishes the result to `store/firebaseAuth.store.isSignedIn`.
   Failures retry on a bounded backoff (2s → 5s → 15s) because a cancelled RTDB listener never
   recovers on its own; without the retry a single startup network blip would leave chat dead until
   the next login.
4. **Every RTDB subscription is gated on `isSignedIn`** — `useMessages`, `useUnreadMessages`, and
   `useChallengeUpdates` all include it in their effect guard *and* dep array. This ordering matters:
   subscribing before sign-in completes gets the listener permission-denied and **cancelled**, and
   Firebase does not retry it when auth later arrives. Flipping `isSignedIn` re-runs the effects,
   which is what actually establishes the listeners.

**The rules** live at `database.rules.json` (repo root) and must be pasted into **both** Firebase
projects — stage and prod. Read is `auth != null` on `challenges/$challengeId/{messages,update}`,
everything else denied, no client writes at all (the backend never needs a rule). `messages` declares
`.indexOn: ["timestamp"]` for the unread query's `orderByChild('timestamp')`. Committing the file
does not deploy it — see `docs/firebase-setup.md` step 7.

**Firebase Authentication must be enabled** in each project's console (Build → Authentication → Get
started). No sign-in provider needs turning on; custom tokens work without one. If it was never
initialized, `signInWithCustomToken` fails with `CONFIGURATION_NOT_FOUND`.

## Behavior — sending (`POST /api/challenge/:challenge_id/message`)
`message.controller.ts → sendMessage`:
1. Requires non-empty `content` **or** an image (multipart). Rejects empty (400).
2. If an image is attached, uploads it to S3 under the `chat/{challenge_id}/{user}` prefix; stores the
   **S3 key** on the row (not a URL).
3. Persists the `Message` (`createMessage`).
4. Writes the RTDB **stub** via `firebaseService.writeMessageNotification` (adds `timestamp: Date.now()`).
5. Fires an FCM push via `sendMessageNotification` (fire-and-forget; content is the text, or `'Image'`).
6. Responds 201 with the message, its `image_url` swapped to a fresh **presigned** URL.

## Behavior — reading (`GET /api/challenge/:challenge_id/message?page&limit`)
`getMessages`: paginated (`page`/`limit`, default 1/10), returns messages **plus** a top-level
`pagination` block. For each row it presigns the message image and the sender's profile image (only
when the stored value `isS3Key`). Response shape includes a `sender` object (note: the current code
nests a `sender.sender` duplicate — a known quirk, safe but redundant).

## Behavior — realtime + unread (mobile)
- **Live updates** (`hooks/useMessages.ts`): loads page 1 over REST (sorting newest-first for an
  inverted `FlatList`), then subscribes via `subscribeToNewMessages` (`onChildAdded` on the RTDB
  stub path). **On any new stub it re-fetches page 1 over REST** (not the stub content). `fetchMore`
  pages backwards; `send` posts via REST. Loading is guarded by refs to avoid overlapping fetches.
- **Unread counts** (`hooks/useUnreadMessages.ts` + `firebase-chat.service.getUnreadMessageCount`):
  per active challenge, queries RTDB stubs with `timestamp > lastSeen` (`orderByChild('timestamp')`,
  `startAt(lastSeen+1)`), counts those **not** `sent_by` the current user, and sums a `totalUnread`
  for the badge. Subscriptions are created/torn down as the active-challenge list changes.
- **Last-seen** (`store/lastSeen.store.ts`): `lastSeenTimes: { [challengeId]: timestamp }`, persisted
  to `AsyncStorage`. `updateLastSeen(challengeId)` is called whenever `useMessages` loads a page (i.e.
  opening/viewing the chat marks it read).
- **Challenge updates** (`subscribeToChallengeUpdate`, RTDB `challenges/{id}/update`) is a **separate**
  signal channel (challenge state changed) consumed by `useChallengeUpdates`, not chat messages.
- **Subscription failures.** Every `firebase-chat.service` subscriber takes an optional `onError`, and
  all of them route through one `handleSubscriptionError` that `console.warn`s under `__DEV__` and
  forwards to the caller. `useMessages` turns it into its `error` state ("Live chat updates are
  unavailable"); `useUnreadMessages` falls back to a count of 0. Never use `console.error` here — it
  red-boxes in dev, which is how the original permission-denied bug presented.

## Edge cases
- **Empty message:** rejected server-side (needs content or image).
- **Stub without content:** by design — the client must re-fetch over REST; a dropped RTDB event only
  delays the next refresh (the next stub re-pulls page 1).
- **Unread excludes own messages** and only counts stubs after `lastSeen`; a `null` lastSeen counts all
  others' messages.
- **Presigned URLs are regenerated on every GET** (they expire), so image URLs are not stable/cacheable
  long-term.
- **System messages** (e.g. the weight-log prompt) are written with `sent_by: 'System'` and no user, all
  through `systemMessage.service.postSystemMessage` — see `docs/modules/backend.md`.

## Implementation files
- Backend: `controllers/firebaseAuth.controller.ts` (`getFirebaseToken`),
  `routes/auth.route.ts` (`GET /firebase-token`),
  `controllers/message.controller.ts` (`sendMessage`, `getMessages`),
  `services/database.service/message.service.ts` (`createMessage`, `getMessages`),
  `services/firebase.service.ts` (`writeMessageNotification` RTDB stub),
  `services/notification.service.ts` (`sendMessageNotification` FCM),
  `services/systemMessage.service.ts` (`postSystemMessage` — persist + stub + push for System messages),
  `services/s3.service.ts`
  (image upload + presign), `routes/challenge.route/message.route.ts`, `schemas/message.schema.ts`,
  domain `message.ts` (`MessageAttributes`, `MessageCreationAttributes`, `MessageResponse`).
- Mobile: `services/chat.service.ts` (REST `getMessages`/`addMessage`),
  `services/firebase-chat.service.ts` (RTDB subscribe/unread/update),
  `services/firebase-auth.service.ts` (custom-token exchange),
  `hooks/useMessages.ts`, `hooks/useUnreadMessages.ts`, `hooks/useFirebaseAuth.ts`,
  `store/lastSeen.store.ts`, `store/firebaseAuth.store.ts`,
  `screens/play-challenge/Chat.tsx`, `utils/firebase.ts` (RTDB accessors).
- Rules: `database.rules.json` (repo root, applied manually per Firebase project).

## Config
Firebase RTDB + Admin SDK (backend credential `env.firebaseServiceAccount`, built in `config/env.ts`
from the `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` env vars — see
`.env.example`; mobile `google-services.json` / `GoogleService-Info.plist`); S3 credentials for chat
images; FCM for push.
See `apps/backend/.env.example`.

**The backend is the sole RTDB stub writer** — `firebaseService.writeMessageNotification`, reached from
exactly two places: `message.controller.sendMessage` (user messages) and
`systemMessage.service.postSystemMessage` (every `sent_by: 'System'` message — weigh-in prompt, bingo
completion, challenge completion, auto-rollover reminder). Before 2026-08-05 the nine system-message
callers each inlined their own persist + stub + push sequence; they now all route through
`postSystemMessage`, so this is the only place to change how a system message fans out. Mobile only
*subscribes*; it never writes stubs. A dead mobile copy of `writeMessageNotification` was deleted
2026-08-05 (it had never been called), along with the `set` import it exclusively used. Keep it that
way: a mobile-side write would race the backend's.
