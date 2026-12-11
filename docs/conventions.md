# Conventions

These reflect patterns observed in the ported code. Follow the conventions of the app you are
editing — they differ deliberately by stack.

## Monorepo-wide

- **Package manager:** npm workspaces. Install from the repo root (`npm install`). Never commit a
  per-app `package-lock.json` for workspace members (backend/admin/web) — the root lockfile owns them.
- **`apps/mobile` is the exception:** it keeps its own `package-lock.json` and is installed with
  `npm run mobile:install`. Do not add it to the root `workspaces` array.
- **Workspace package names:** `@healthbingo/<app>` for backend/admin/web. The mobile package name
  stays `HealthBingo` because it maps to the native app identity.
- **Task running:** prefer root scripts (`npm run dev|build|lint|check`) which fan out via Turbo.
- **Node:** `engines` floor `>=22.9.0` on every workspace member; `.nvmrc` / `.node-version` pin
  the exact dev/CI version `24.13.1` (Node 24 LTS). The backend is the strictest consumer (Heroku
  reads `engines`).
- **Comments:** no block comments (`/* … */`, `/** … */`) in source. Code-level explanation lives in
  `docs/`, not inline. Where a note is genuinely necessary, use a **single-line** `//` comment only.
  JSX section labels (`{/* … */}`) are treated as block comments and removed.
- **File-size budgets:** UI files ≤300 lines, logic files ≤200 (see CLAUDE.md). **Exemption:**
  vendored shadcn/ui primitives under `apps/admin/src/components/ui/*` are generated third-party code
  and are **not** held to the budget or refactored. Remaining first-party violations are tracked in
  `docs/known-issues.md` §7 and split incrementally (behaviour-preserving, one file per change).

## `apps/backend`

- **Language:** TypeScript (strict), compiled with `tsc` to `dist/`.
- **Layering:** `routes/ → controllers/ → services/ → database/models/`. Keep HTTP concerns in
  controllers, business logic in services, persistence in models.
- **Files are suffix-named by role:** `*.route.ts`, `*.controller.ts`, `*.service.ts`, `*.schema.ts`.
  Models are PascalCase class files (`User.ts`). Domain types are no longer local `*.interface.ts`
  files — they live in `@healthbingo/domain` (flat, suffix-less) and are re-exported through the
  `src/interfaces/index.ts` barrel; see `docs/modules/packages.md`.
- **Validation:** Joi schemas in `src/schemas`, applied via `express-joi-validation`.
- **Never hand-roll a notification fan-out.** Posting a `sent_by: 'System'` message goes through
  `services/systemMessage.service.postSystemMessage` (persist + RTDB stub + FCM push, failures logged
  and swallowed) — with `postWeighInPromptIfDue` for the weigh-in prompt specifically, and
  `WEIGH_IN_PROMPT` as the only copy of that string. Signalling that a challenge changed goes through
  `services/notification.service.notifyChallengeUpdated`, never a bare
  `firebaseService.writeChallengeUpdateNotification` wrapped in your own try/catch. Both existed as
  copy-pasted blocks at 9 and 15 sites respectively before 2026-08-05; the message text had drifted
  into eight separate string literals. See `docs/modules/backend.md`.
- **DB columns are snake_case; model attributes/associations use the documented foreign keys**
  (e.g. `organizer_id`, `user_id`, `challenge_id`) — see `docs/data-model.md`.
- **Env:** all backend env vars are read once through `src/config/env.ts`, which calls
  `dotenv.config()` and exports a typed `env` object (defaults applied); import `env` from
  `src/config` rather than touching `process.env`. That includes `env.firebaseServiceAccount`, the
  Firebase admin credential assembled from `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` /
  `FIREBASE_PRIVATE_KEY`. `src/database/index.ts` also builds its Sequelize instance from `env`; the
  only holdout is `src/database/config.js` — read by `sequelize-cli` outside the TS build — which
  keeps its own `require('dotenv')` and duplicates the dialect/SSL settings by necessity. Template at
  `apps/backend/.env.example`. **`apps/backend/.env` holds real credentials and is gitignored (root
  `.gitignore`) — keep it that way;** only `.env.example` is committed, and it carries names, not
  values.
- **Lint:** ESLint 8 + `@typescript-eslint`. Scripts: `dev` (ts-node-dev), `build`, `check`
  (`tsc --noEmit`), `lint`, `db:migrate|seed|reset` (sequelize-cli).

## `apps/admin`

- **Stack:** Vite + React 18 + TypeScript, `type: module`.
- **UI:** shadcn/ui (Radix primitives in `src/components/ui`) + Tailwind; `components.json` drives
  shadcn generation. Icons via `lucide-react`. The generated `src/components/ui/*` primitives are
  **vendored third-party code and exempt from the file-size budget** (e.g. `sidebar.tsx`,
  `chart.tsx`) — do not split them; they track upstream shadcn.
- **Routing:** React Router (`src/App.tsx`). Every page except `/login` is wrapped in
  `ProtectedRoute`. Page components live in `src/pages`.
- **Data:** TanStack Query for server state; API calls in `src/services`; client state in `src/stores`.
- **Forms/validation:** `react-hook-form` + `zod` + `@hookform/resolvers`.
- **Lint:** ESLint 9 flat config (`eslint.config.js`) — note this differs from backend/mobile (ESLint 8).

## `apps/web`

- **Stack:** Astro 5 + Tailwind. Pages are `.astro` files in `src/pages`; layouts in `src/layouts`.
- **Content:** blog is an Astro content collection (`src/content.config.ts`) loaded from the API at
  build time; FAQ data in `src/data/faqs.ts`.
- **No runtime backend coupling.** The blog loader is the one build-time exception; pages must not
  call the API from the browser.

## `apps/mobile`

- **Stack:** React Native 0.78, React 19, TypeScript.
- **State:** Zustand stores in `src/store`. **Navigation:** React Navigation; navigators in
  `src/navigation` (`AppNavigator` + per-flow navigators). Screens grouped by flow in `src/screens`.
- **API/native integration:** `src/services/*` (one service per backend domain, plus `fcm`,
  `firebase-chat`, `sound`). Theme in `src/theme`, shared types in `src/types`.
- **Lint/format:** ESLint 8 (`@react-native/eslint-config`) + Prettier 2.8.8.
- **The UI is light-only — never rely on a platform default colour.** Every `TextInput` sets an
  explicit `color` **and** `placeholderTextColor` from `src/theme`; every `Text` on a coloured
  surface sets `color`. Unset colours resolve from the OS theme, so on a device in dark mode they
  render light-on-light and vanish. Both platforms are also pinned to the light appearance in native
  config (see `docs/modules/mobile.md` § *Native config*) — that pin is the safety net, not the
  licence to omit the style.
- **Native config lives in `android/` and `ios/`.** `google-services.json`,
  `GoogleService-Info.plist`, and signing keystores are committed (as in the source repo) — treat
  as sensitive.

## Documentation discipline
Every code-touching session updates the relevant `docs/` files and appends to `docs/changelog.md`
(see `CLAUDE.md`). Mark unverified facts as `[UNKNOWN — needs verification]`.
