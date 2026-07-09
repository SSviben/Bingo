# Module: admin (`@healthbingo/admin`)

Vite + React 18 + TypeScript + shadcn/ui operator dashboard. Path: `apps/admin`.

## Responsibilities
Authenticated back-office for HealthBingo operators. Consumes the backend REST API. Data-fetch
pattern: **page → hook → service → `apiClient`** (JWT + refresh) → backend; client cache/UI state in
Zustand stores or local React state.

## Pages (`src/pages`) & routes (`src/App.tsx`)
| Route | Page | Uses | Purpose |
|---|---|---|---|
| `/login` | `Login.tsx` | `useAuth().login` | Operator login (only unprotected route). |
| `/` | `ComingSoon.tsx` / dashboard home | — | Landing after login. |
| `/users` | `UserManagement.tsx` | `useUsers` + `userStore`, `CreateAdminModal`, `SortableTable` | List/search/paginate users; create admins; delete. |
| `/revenue` | `Revenue.tsx` | `useRevenue` + `utils/revenueFormatters`, `recharts` | Total + daily/weekly/monthly/date-range revenue; bar chart + tables. |
| `/bingocards` | `BingoCardManagement.tsx` | `useBingoCards` + `bingoCardStore`, `CreateBingoCardModal`, `BingoCardItem` | CRUD bingo-card templates, filter by category. |
| `/challenges` | `ChallengeManagement.tsx` | `useChallenges` (**local state**), `SortableTable` | List challenges, status transitions, start-next-week, delete. |
| `/promocodes` | `PromoCodeManagement.tsx` | `usePromoCodes` + `promoCodeStore` | CRUD promo codes; **inline** create/edit modals (dup — see known-issues #7). |
| `/admin-chat` | `AdminChat.tsx` | `adminChatService`, `utils/adminChatFormat`, `utils/adminChatFollowUp`, `AdminChatFollowUpPanel` | OpenAI-backed admin chat. **Implemented but gated behind `ComingSoon` in `App.tsx`** (intentional, not dead). |
| `*` | `NotFound.tsx` | — | 404. |

All routes except `/login` are wrapped in `ProtectedRoute`.

## Core plumbing (`src/lib`, `src/config`, `src/contexts`)
| File | Exports | Code logic |
|---|---|---|
| `lib/apiClient.ts` | `apiRequest<T>`, `apiRequestRaw<T>` | **The single REST client.** `execute()` fetches `API_BASE_URL+endpoint` with JSON headers + `getAuthHeader()` (Bearer from `authStore`). On **401**: if a refresh token exists and retry allowed, refresh **once** via a shared `refreshPromise` (concurrent 401s → one refresh: `POST /api/auth/refresh-token` with expired Bearer + `Refresh-Token` header), update the store, retry once; else `redirectToLogin()` (logout + `window.location='/login'`). On other non-OK, throws `errorData.error?.message ?? message`. `apiRequest` unwraps the `{data}` envelope; `apiRequestRaw` returns the whole body (for endpoints with sibling `pagination`). |
| `config/index.ts` | `API_BASE_URL` | Reads `import.meta.env.VITE_API_BASE_URL`, falling back to `http://localhost:3000` when unset. Set the var in `apps/admin/.env` (see `.env.example`); `src/vite-env.d.ts` types it. |
| `contexts/AppContext.tsx` | `AppProvider`, `useAppContext` | Tiny context holding `sidebarOpen` + `toggleSidebar` for the layout shell. |
| `lib/utils.ts` | `cn(...inputs)` | shadcn helper: `twMerge(clsx(inputs))` for conditional Tailwind classes. |

## Admin-chat utilities (`src/utils`)
| File | Exports | Code logic |
|---|---|---|
| `adminChatFormat.ts` | `formatAdminChatAnswer(content)` | If the assistant reply is a JSON string (`{`/`[`), parse and pretty-render it as markdown (nested objects → `**key**: value`, arrays of objects → bullet rows via `formatObjectList`); otherwise return the raw text. Internal helpers `formatCell`/`formatObjectList`/`formatParsedValue`. |
| `adminChatFollowUp.ts` | `FollowUpSelections` type, `buildFollowUpSummary(followUp, selections)` | Turns the user's follow-up choices into a prompt appendix. Maps selection ids → labels, then infers **tool parameters**: `inferDaysFromLabel` (`"last N days"`→N, `"all time"`→0, `"today"`→1) and `inferStatusFromLabel` (validates against the 6 challenge statuses). Appends explicit "you must call DB tools with these params, don't invent counts" instructions. |

## Services (`src/services`) — thin API wrappers, each a singleton class instance
| File | Methods | Endpoints |
|---|---|---|
| `authService.ts` | `login(credentials)` (adds `role:'admin'`), `logout()` (noop) | `POST /api/auth/signin`. Uses raw `fetch` (pre-auth, bypasses `apiClient`). |
| `userService.ts` | `getUsers(params)`, `createAdmin(userData)`, `deleteUser(id)` | `GET /api/user` (query: sort/desc/pageNumber/pageSize/search), `POST /api/user/admin`, `DELETE /api/user/:id`. |
| `revenueService.ts` | `getTotalRevenue`, `getDailyRevenue`, `getWeeklyRevenue`, `getMonthlyRevenue`, `getRevenueByDateRange(start,end)` | `GET /api/payment/revenue/{total,daily,weekly,monthly,range}`. |
| `bingoCardService.ts` | `getBingoCards(categoryId?,page?,size?,search?)`, `createBingoCard`, `deleteBingoCard`, `getChallengeCategories` | `GET/POST/DELETE /api/bingo-card`, `GET /api/challenge-category`. Defaults empty arrays/pagination if missing. |
| `challengeService.ts` | `getChallenges(params)` (uses `apiRequestRaw` for top-level `pagination`), `startNextWeek`, `deleteChallenge`, `updateChallengeStatus` | `GET /api/challenge/admin`, `POST …/start-next-week`, `DELETE …/:id`, `PATCH …/:id/status`. |
| `promoCodeService.ts` | `getPromoCodes`, `createPromoCode`, `updatePromoCode`, `deletePromoCode`, `togglePromoCodeStatus` | `GET/POST /api/promo`, `PATCH/DELETE /api/promo/:id`, `PATCH …/:id/toggle`. |
| `adminChatService.ts` | `send(messages)` (strips to `{role,content}`) | `POST /api/admin-chat`. |

## Stores (`src/stores`) — Zustand + `persist`
| File | State | Notes |
|---|---|---|
| `authStore.ts` | `user`, `token`, `refreshToken`, `isAuthenticated`, `isLoading`, `error` + `login`/`setTokens`/`logout`/… | Persists (`auth-storage`) only user/tokens/isAuthenticated. `setTokens` is what `apiClient` calls after refresh. |
| `userStore.ts` | `users` + pagination/search/sort/loading/error + CRUD mutators | Persists only `users`. Changing pageSize/search/sort resets `currentPage` to 1. |
| `promoCodeStore.ts` | `promoCodes` + page/search + **selectors** `getFilteredPromoCodes`/`getCurrentPromoCodes`/`getTotalPages` | Client-side filter + pagination (this list is fetched whole, paged in memory). |
| `bingoCardStore.ts` | `bingoCards` + page/search/category + `getFilteredBingoCards` | Defensive `Array.isArray` guards + custom `merge` on rehydrate (tolerates corrupt persisted state). |
| `themeStore.ts` | `theme` + `setTheme`/`applyTheme` | `applyTheme` toggles `light`/`dark` classes on `<html>`; `'system'` follows `prefers-color-scheme`. Persists (`theme-storage`). |

## Hooks (`src/hooks`)
Each hook composes a service (async CRUD with try/catch → `isLoading`/`error`) and, for cached lists,
its store. **Architectural inconsistency:** `useUsers`/`useBingoCards`/`usePromoCodes` back onto a
Zustand store, but `useChallenges` and `useRevenue` keep everything in **local `useState`** (no store).
- `useAuth.ts` — wraps `authService` + `authStore`; `login` sets loading→calls service→stores `{user,token,refreshToken}`; `logout` clears store.
- `useUsers.ts` / `useBingoCards.ts` / `usePromoCodes.ts` — fetch + mutate via service, mirror into the matching store.
- `useChallenges.ts` — local state; two effects refetch on page/status change and on a 500ms-debounced `searchTerm`; exposes `startNextWeek`/`deleteChallenge`/`updateChallengeStatus` (each refetches).
- `useRevenue.ts` — local state; loads total once, then daily/weekly/monthly on `period` change; `fetchRevenueByDateRange` for the custom range.
- `useTheme.ts` — wraps `themeStore`. `use-toast.ts` / `use-mobile.tsx` — stock shadcn hooks (kebab-case by shadcn convention).

## Types (`src/types/`)
Client-side API contract types, split by domain into sibling files and re-exported from
`index.ts` (a barrel — all consumers import from `@/types`): `auth.ts` (`User`, `AuthResponse`,
`LoginRequest`), `promo.ts` (`PromoCode` +Create/Update), `bingoCard.ts` (`BingoCard`/`BingoCardType`
+Create/Update), `common.ts` (`Theme`), `revenue.ts` (`RevenuePeriod` +
`Daily/Weekly/Monthly/DateRange/TotalRevenue` + `PaymentHistory*`), `challenge.ts`
(`ChallengeCategory`, `Challenge`/`ChallengeStatus`/`ChallengePlan` +organizer/pagination/response),
and `adminChat.ts` (`AdminChat*` follow-up types consumed by the chat utils/panel).
> **Drift vs `@healthbingo/domain` (known-issue #2):** these are **re-declared locally**, not imported
> from the domain package, and have diverged — timestamps are camelCase (`createdAt`/`updatedAt`) vs the
> domain's snake_case; `ChallengePlan` adds `'basic'` (absent from domain `CategoryPlan`); admin
> `ChallengeStatus` drops `'finish'` (keeps `'finishing'`). Reconcile incrementally.

## Components (`src/components`)
App-specific: `MainLayout`, `Sidebar`, `SortableTable` (reusable sortable/paginated table used by the
management pages), `CreateBingoCardModal`, `CreateAdminModal`, `BingoCardItem`, `SignIn`,
`AdminChatFollowUpPanel`, `theme-provider`. Plus `ui/` = 50 vendored shadcn primitives
(**budget-exempt**, see `docs/conventions.md`).

## Stack notes
- Server state: TanStack Query available; forms: react-hook-form + zod. Path alias `@/*` → `src/*`.
- UI: Radix primitives + Tailwind (shadcn). `components.json` drives generation.
- **ESLint 9 flat config** (`eslint.config.js`) — differs from backend/mobile (ESLint 8).
- Scripts: `dev` (vite --host), `build`, `build:dev`, `lint`, `check` (`tsc -b`), `preview`,
  `start` (`serve` on `dist`). `check` participates in the root Turbo `check` fan-out.
- `Procfile` (`web: npm start`) is **legacy** — admin deploys to **Cloudflare Pages** (host-native
  Git integration), not Heroku, so the Procfile is a dead artifact from the old Heroku setup. See
  `docs/deployment.md` and `docs/known-issues.md` #12 (slated for removal in a cleanup pass).

## Depends on
`apps/backend` REST API (runtime); `@healthbingo/domain` (currently only loosely — see drift note).
