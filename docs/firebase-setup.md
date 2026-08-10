# Firebase Setup (stage + production)

HealthBingo uses Firebase for two things: **push notifications** (Firebase Cloud Messaging / FCM)
and **realtime chat/notification stubs** (Firebase Realtime Database). The backend talks to Firebase
with a **service-account key**; the mobile apps ship a Firebase **config file** per platform.

We run **two separate Firebase projects**, one per environment (matches the isolated-per-env topology
in `docs/decisions/0003-cicd-and-deployment.md`):

| Environment | Firebase project (suggested name) | Backend host | Used by |
|---|---|---|---|
| **stage** | `HealthBingo Stage` | Heroku (stage) | testers, TestFlight, Play internal |
| **production** | `HealthBingo Production` | Heroku (prod) | real users |

App identifiers (needed when registering apps — they differ per platform):
- **iOS bundle ID:** `com.healthbingo.app`
- **Android package name:** `com.healthbingo`

---

## Part A — For the project owner (send this section as-is)

> Hi! I need you to create **two** Firebase projects (one for testing, one for the live app) and add
> me as an Owner so I can finish the setup. Firebase is Google's free service that powers the app's
> notifications and chat. It takes about 10 minutes. Please follow the steps below — no technical
> knowledge needed.

### 1. Sign in
- Go to **https://console.firebase.google.com** and sign in with your Google account.
  (If you don't have one, create a free Google account first.)

### 2. Create the first project — "HealthBingo Stage"
1. Click **"Create a project"** (or "Add project").
2. Name it **`HealthBingo Stage`**. Click **Continue**.
3. If it asks about **Google Analytics**, you can turn it **off** (toggle off) and click **Continue** /
   **Create project**. We don't need it.
4. Wait for it to finish, then click **Continue**.

### 3. Create the second project — "HealthBingo Production"
- Repeat step 2, but name this one **`HealthBingo Production`**.

> You should now have two projects. You do **not** need to add a credit card — the free plan is fine
> to start.

### 4. Add me (the developer) to BOTH projects
Do this **once for each** project:
1. Open the project (click its name on the Firebase home page).
2. Click the **gear icon** ⚙️ (top-left, next to "Project Overview") → **Project settings**.
3. Open the **"Users and permissions"** tab.
4. Click **"Add member"**.
5. Enter my email address: **`<DEVELOPER_EMAIL_HERE>`**
6. In the **Role** dropdown, choose **Owner**.
7. Click **"Add member"**.

### 5. Tell me you're done
Just reply **"done"** — I'll get an email invite from Google for each project and take it from there.
You don't need to send me any passwords or files.

*(That's everything on your side. Thank you!)*

---

## Part B — Developer checklist (after you accept the invites)

Do **every step twice** — once for **Stage**, once for **Production** — and keep the two sets of
values clearly separated. Never mix a stage value into a prod deploy or vice versa.

### 0. Accept the invites
- Accept both Google/Firebase email invites. Confirm both projects appear at
  https://console.firebase.google.com.

### 1. Create the Realtime Database (required — chat/notifications break without it)
1. Left sidebar → **Build → Realtime Database** → **Create Database**.
2. Pick a location (e.g. `us-central1`). Keep it the same idea across both projects.
3. Start in **Locked mode** (we set rules later). Click **Enable**.
4. **Copy the database URL** shown at the top — looks like
   `https://<project-id>-default-rtdb.<region>.firebasedatabase.app`.
   → this is **`FIREBASE_DATABASE_URL`**.

### 2. Generate the backend service-account key
1. **gear ⚙️ → Project settings → Service accounts** tab.
2. Click **"Generate new private key"** → **Generate key**. A `.json` file downloads.
3. Open the JSON and pull out three values:
   - `project_id`  → **`FIREBASE_PROJECT_ID`**
   - `client_email` → **`FIREBASE_CLIENT_EMAIL`**
   - `private_key`  → **`FIREBASE_PRIVATE_KEY`**
4. **Handle the key file like a password.** Do **not** commit it to git — a key was leaked exactly
   this way before (see *Relationship to the leaked key* below). Delete the downloaded file once the
   values are stored in the host's config vars.

### 3. Register the mobile apps
**Android:**
1. Project settings → **General** tab → **Your apps** → **Add app → Android**.
2. Package name: **`com.healthbingo`** (exactly — no `.app`).
3. Download **`google-services.json`**.

**iOS:**
1. **Add app → iOS (Apple)**.
2. Bundle ID: **`com.healthbingo.app`**.
3. Download **`GoogleService-Info.plist`**.

> These per-project config files are what switch the mobile app between stage and prod Firebase.
> Drop the downloaded **stage** files into `apps/mobile/env/stage/` and the **prod** files into
> `apps/mobile/env/prod/` (replacing the `REPLACE_ME_*` placeholders), and set each env's
> `app.json` values. The build-time env switch (below) copies the right pair into place per lane.

### 4. Enable iOS push (APNs key)
FCM can't deliver to iOS without an Apple **APNs authentication key**:
1. In the Apple Developer portal, create/obtain an **APNs Auth Key** (`.p8`) — note its **Key ID**
   and your **Team ID** (`79PFQUPNG5`).
2. Firebase → Project settings → **Cloud Messaging** tab → **Apple app configuration** → upload the
   `.p8` with the Key ID + Team ID.
   (One APNs key can be reused across both Firebase projects.)

### 5. Set the backend config vars per environment
On the matching Heroku app (stage app ← Stage project, prod app ← Production project), set:

| Config var | Source |
|---|---|
| `FIREBASE_PROJECT_ID`    | service-account JSON `project_id` |
| `FIREBASE_CLIENT_EMAIL`  | service-account JSON `client_email` |
| `FIREBASE_PRIVATE_KEY`   | service-account JSON `private_key` |
| `FIREBASE_DATABASE_URL`  | Realtime Database URL from step 1 |

> **`FIREBASE_PRIVATE_KEY` gotcha:** the backend does `.replace(/\\n/g, '\n')`
> (`apps/backend/src/config/env.ts`), so store the key with its newlines as the **literal two
> characters `\n`** (backslash + n), wrapped in one line. If your host stores real newlines instead,
> the value still works only if those `\n` sequences survive — verify with the healthcheck in step 8.

### 6. Enable Authentication (required — the mobile client cannot read the database without it)
1. Left sidebar → **Build → Authentication** → **Get started**.
2. **Do not enable any sign-in provider.** The app signs in with a **custom token** minted by the
   backend (`GET /api/auth/firebase-token`), which needs no provider — but the Identity Platform must
   be initialized, which is what clicking *Get started* does. Skip this and every mobile sign-in
   fails with `CONFIGURATION_NOT_FOUND`, which then presents as `permission-denied` on every chat
   listener.

### 7. Set the Realtime Database security rules
Locked mode denies everything, including the mobile client — the backend writes with the admin SDK
and bypasses rules, so a locked database looks fine from the server and is completely dead on the
app. This is exactly the bug fixed on 2026-08-06.

The rule set is committed at **`database.rules.json` in the repo root**. Committing it does **not**
deploy it. Apply it per project: **Realtime Database → Rules** tab → paste the file's contents →
**Publish**. Do this for stage *and* prod.

It grants read on `challenges/$challengeId/messages` and `challenges/$challengeId/update` to
`auth != null` and denies everything else; there are no client write rules because only the admin SDK
writes. `messages` carries `.indexOn: ["timestamp"]` for the unread-count query. Do not widen it to
world-readable — the stubs carry sender user ids and timestamps. See `docs/features/chat.md`.

### 8. Verify
- Backend boots without the "Failed to initialize Firebase" error (`firebase.service.ts`).
- A push notification is delivered end-to-end (trigger a challenge update / chat message on stage).
- The chat/notification RTDB writes appear under the database.
- On the app: open a challenge chat, send a message from a second account, confirm the unread badge
  increments and the thread refreshes without a `permission-denied` warning in the Metro log.

---

## Multi-environment mobile config (implemented)

`apps/mobile` selects its Firebase project (and backend/keys) per build via a **build-time config
swap** keyed on `APP_ENV ∈ {dev, stage, prod}` — see `docs/features/mobile-environments.md` for the
full mechanism. Source of truth is `apps/mobile/env/<env>/`:

```
apps/mobile/env/{dev,stage,prod}/
  google-services.json      # → android/app/google-services.json
  GoogleService-Info.plist  # → ios/GoogleService-Info.plist
  app.json                  # apiBaseUrl, stripePublishableKey, googleWebClientId, googleIosClientId
```

`apps/mobile/scripts/set-env.mjs <env>` copies the chosen env's Firebase files into the active build
locations and regenerates `src/config/env.generated.ts`. The committed default is **dev**, which
points at the **`healthbingo-stage`** Firebase project, so local builds work with no extra step.
Fastlane runs the script per lane: `beta` → **stage** (TestFlight / Play internal), `release` →
**prod** (App Store / Play production).

**Why a config swap and not flavors/schemes:** TestFlight and the App Store are the *same* app record,
so stage and prod must share the store bundle id (`com.healthbingo.app` / `com.healthbingo`) — they
can only differ by baked-in config, not by applicationId. See `docs/decisions/0005-mobile-env-config.md`.

**Stage/prod wiring is complete (2026-08-04).** `env/stage/` and `env/prod/` hold the real downloaded
files and values — no `REPLACE_ME_*` sentinels remain. Client Firebase config files are safe to commit;
they ship inside the app binary.

## Relationship to the leaked key

**Closed 2026-08-04.** The old project's service-account key (`health-bingo-a4f88`) was committed to
git history and was a live credential for as long as that project existed. The whole
`health-bingo-a4f88` GCP/Firebase project has now been **deleted** and both backends run on the new
projects, so the leaked key authenticates to nothing and the exposure is neutralized. GCP never reuses
project IDs, so the old ID cannot be re-claimed.
