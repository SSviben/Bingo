# Module: admin (`@healthbingo/admin`)

Vite + React 18 + TypeScript + shadcn/ui operator dashboard. Path: `apps/admin`.

## Responsibilities
Authenticated back-office for HealthBingo operators. Consumes the backend REST API.

## Pages (`src/pages`) & routes (`src/App.tsx`)
| Route | Page | Purpose |
|---|---|---|
| `/login` | `Login.tsx` | Operator login (only unprotected route). |
| `/` | `ComingSoon.tsx` / dashboard home | Landing after login. |
| `/users` | `UserManagement.tsx` | Manage users. |
| `/revenue` | `Revenue.tsx` | Revenue / payments reporting. |
| `/bingocards` | `BingoCardManagement.tsx` | Manage bingo card templates. |
| `/challenges` | `ChallengeManagement.tsx` | Manage challenges. |
| `/promocodes` | `PromoCodeManagement.tsx` | Manage promo codes. |
| `/admin-chat` | `AdminChat.tsx` | OpenAI-backed admin chat assistant. |
| `*` | `NotFound.tsx` | 404. |

All routes except `/login` are wrapped in `ProtectedRoute`.

## Structure (`src/`)
`components/` (incl. shadcn `ui/`), `pages/`, `config/`, `contexts/`, `hooks/`, `lib/`,
`services/` (backend API calls), `stores/`, `types/`, `utils/`, `App.tsx`, `main.tsx`.

## Stack notes
- Server state: TanStack Query. Forms: react-hook-form + zod.
- UI: Radix primitives + Tailwind (shadcn). `components.json` drives generation.
- **ESLint 9 flat config** (`eslint.config.js`) — differs from backend/mobile (ESLint 8).
- Scripts: `dev` (vite --host), `build`, `build:dev`, `preview`, `start` (`serve` on `dist`), `lint`.
- `Procfile` present (`[UNKNOWN — needs verification]` deployment target).

## Depends on
`apps/backend` REST API (runtime).
