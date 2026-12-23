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
| `/` | `UserManagement.tsx` (same as `/users`) | see `/users` | Landing after login. |
| `/users` | `UserManagement.tsx` | `useUsers` + `userStore`, `CreateAdminModal`, `MarketingConsentCell`, `SortableTable` | List/search/paginate users; create admins; delete. Marketing column (with admin **Opt out**), consent filter and **Download email list** — `docs/features/user-auth.md` § *Marketing consent*. Two effects refetch: one on page/sort/`consentFilter`, one on a 500ms-debounced `searchTerm`. |
| `/revenue` | `Revenue.tsx` | `useRevenue` + `utils/revenueFormatters`, `recharts` | Total + daily/weekly/monthly/date-range revenue, per currency (`CurrencyAmounts` lists the totals; a selector picks the chart/table currency when there are several); bar chart + tables. A payment outlives its user and its challenge (both are nullable in `types/revenue.ts`), so the payment-history table shows "Deleted user" / "-" for those. |
| `/bingocards` | `BingoCardManagement.tsx` | `useBingoCards` + `bingoCardStore`, `CreateBingoCardModal`, `BingoCardItem` | CRUD bingo-card templates, filter by category. |
| `/challenges` | `ChallengeManagement.tsx` | `useChallenges` (**local state**), `SortableTable` | List challenges, status transitions, start-next-week, delete. `SortableTable` sorts by reading `row[column.key]`, so a sortable column's `key` must be the row's field name (`starting_day_of_week`, `createdAt`). |
| `/pricingtiers` | `PricingTiers.tsx` | `usePricingTiers` (TanStack Query), `GrantFormModal`, `UserPicker` | List/create/end/delete pricing tier grants; edit a grant's users and note. See `docs/features/pricing-tiers.md`. |
| `/blog` | `BlogManagement.tsx` | `useBlogPosts` + `useWebsiteUpdate` (TanStack Query), `UpdateWebsiteDialog` | List blog posts with status; create, edit, delete; **Update Website**. See `docs/features/blog.md`. |
| `/blog/new`, `/blog/:id` | `BlogPostEditor.tsx` | `useBlogPosts`, `BlogPostForm`, `RichTextEditor`, `UpdateWebsiteDialog` | Write or edit one post; publish, save as draft, unpublish. |
| `*` | `NotFound.tsx` | — | 404. |

All routes except `/login` are wrapped in `ProtectedRoute`.

**Security headers.** `public/_headers` is copied into the build and applied by Cloudflare Pages to
every response: a Content-Security-Policy allowing scripts only from the app's own origin (the Vite
build emits one external module script and no inline script or `eval`), styles from the app and
Google Fonts, and API calls to any `https:` origin, plus `X-Frame-Options: DENY`. Adding an inline
script or a third-party script tag will be blocked in production until the policy is extended; it
does not apply under `vite dev`.

## Core plumbing (`src/lib`, `src/config`, `src/contexts`)
| File | Exports | Code logic |
|---|---|---|
| `lib/apiClient.ts` | `apiRequest<T>`, `apiRequestRaw<T>` | **The single REST client.** `execute()` fetches `API_BASE_URL+endpoint` with JSON headers + `getAuthHeader()` (Bearer from `authStore`). On **401**: if a refresh token exists and retry allowed, refresh **once** via a shared `refreshPromise` (concurrent 401s → one refresh: `POST /api/auth/refresh-token` with expired Bearer + `Refresh-Token` header), update the store, retry once; else `redirectToLogin()` (logout + `window.location='/login'`). On other non-OK, throws `errorData.error?.message ?? message`. `apiRequest` unwraps the `{data}` envelope; `apiRequestRaw` returns the whole body (for endpoints with sibling `pagination`). |
| `config/index.ts` | `API_BASE_URL` | Reads `import.meta.env.VITE_API_BASE_URL`, falling back to `http://localhost:3000` when unset. Set the var in `apps/admin/.env` (see `.env.example`); `src/vite-env.d.ts` types it. |
| `contexts/AppContext.tsx` | `AppProvider`, `useAppContext` | Tiny context holding `sidebarOpen` + `toggleSidebar` for the layout shell. |
| `lib/utils.ts` | `cn(...inputs)` | shadcn helper: `twMerge(clsx(inputs))` for conditional Tailwind classes. |

## Services (`src/services`) — thin API wrappers, each a singleton class instance
| File | Methods | Endpoints |
|---|---|---|
| `authService.ts` | `login(credentials)` (adds `role:'admin'`), `logout()` (noop) | `POST /api/auth/signin`. Uses raw `fetch` (pre-auth, bypasses `apiClient`). |
| `userService.ts` | `getUsers(params)`, `getEmailList(filters)`, `createAdmin(userData)`, `optOutOfMarketing(id)`, `deleteUser(id)` (+ `UserFilterParams`, `GetUsersParams`) | `GET /api/user` (query: sort/desc/pageNumber/pageSize/search/role/marketing_consent), `GET /api/user/export` (search/marketing_consent; returns the `users` array), `POST /api/user/admin`, `POST /api/user/:id/marketing-opt-out`, `DELETE /api/user/:id`. The module-level `toQueryString` turns a params object into the query, skipping `undefined` and empty values. |
| `revenueService.ts` | `getTotalRevenue`, `getDailyRevenue`, `getWeeklyRevenue`, `getMonthlyRevenue`, `getRevenueByDateRange(start,end)` | `GET /api/payment/revenue/{total,daily,weekly,monthly,range}`. |
| `bingoCardService.ts` | `getBingoCards(categoryId?,page?,size?,search?)`, `createBingoCard`, `deleteBingoCard`, `getChallengeCategories` | `GET/POST/DELETE /api/bingo-card`, `GET /api/challenge-category`. Defaults empty arrays/pagination if missing. |
| `challengeService.ts` | `getChallenges(params)` (uses `apiRequestRaw` for top-level `pagination`), `startNextWeek`, `deleteChallenge`, `updateChallengeStatus` | `GET /api/challenge/admin`, `POST …/start-next-week`, `DELETE …/:id`, `PATCH …/:id/status`. |
| `pricingTierService.ts` | `getGrants`, `createGrant`, `updateGrant`, `deleteGrant` | `GET/POST /api/pricing-tier/grants`, `PATCH/DELETE …/grants/:id`. |
| `blogService.ts` | `getPosts`, `createPost`, `updatePost`, `deletePost`, `uploadImage(file)`, `rebuildWebsite`; module exports `mediaUrl`, `withMediaHost` | `GET/POST /api/blog/admin/posts`, `PATCH/DELETE …/posts/:id`, `POST /api/blog/admin/images` (multipart), `POST /api/blog/admin/rebuild`. |

## Stores (`src/stores`) — Zustand + `persist`
| File | State | Notes |
|---|---|---|
| `authStore.ts` | `user`, `token`, `refreshToken`, `isAuthenticated`, `isLoading`, `error` + `login`/`setTokens`/`logout`/… | Persists (`auth-storage`) only user/tokens/isAuthenticated, in **`sessionStorage`** — the session ends with the tab, and the operator signs in again in a new one. `setTokens` is what `apiClient` calls after refresh. |
| `userStore.ts` | `users` + pagination/search/sort/`consentFilter` (`true`/`false`/`null` = all)/loading/error + CRUD mutators | Persists nothing (user records never reach browser storage). Changing pageSize/search/sort/consentFilter resets `currentPage` to 1. |
| `bingoCardStore.ts` | `bingoCards` + page/search/category + `getFilteredBingoCards` | Defensive `Array.isArray` guards + custom `merge` on rehydrate (tolerates corrupt persisted state). |
| `themeStore.ts` | `theme` + `setTheme`/`applyTheme` | `applyTheme` toggles `light`/`dark` classes on `<html>`; `'system'` follows `prefers-color-scheme`. Persists (`theme-storage`). |

## Hooks (`src/hooks`)
Each hook composes a service (async CRUD with try/catch → `isLoading`/`error`) and, for cached lists,
its store. **Architectural inconsistency:** `useUsers`/`useBingoCards` back onto a Zustand store,
`useChallenges` and `useRevenue` keep everything in **local `useState`** (no store), and
`usePricingTiers` and `useBlogPosts` are the only hooks on TanStack Query (the pattern
`conventions.md` names for server state).
- `useAuth.ts` — wraps `authService` + `authStore`; `login` sets loading→calls service→stores `{user,token,refreshToken}`; `logout` clears store.
- `useUsers.ts` / `useBingoCards.ts` — fetch + mutate via service, mirror into the matching store.
  In `useUsers`, the module-level `currentFilters()` reads `searchTerm` + `consentFilter` from the
  store at call time, so `fetchUsers` and `downloadEmailList` always use the same filter.
  `downloadEmailList` fetches `userService.getEmailList`, maps the rows to a header + string cells
  and hands them to `downloadCsv`; a failure lands in the store's `error`.

## Utils (`src/utils`)
- `revenueFormatters.ts` — date labels for the Revenue page and `formatMoney(cents, currency)` (`"$24.99 AUD"`).
- `csv.ts` — `toCsv(rows)` quotes every cell, doubles embedded quotes, and prefixes `'` to a cell
  starting with `=`, `+`, `-`, `@`, tab or CR so a spreadsheet cannot run it as a formula (names are
  user-supplied). `downloadCsv(filename, rows)` prepends a UTF-8 BOM (so Excel reads accented names),
  builds a `Blob`, and clicks a temporary `<a download>` — no server round-trip and nothing the
  Content-Security-Policy blocks.
- `usePricingTiers.ts` — `useQuery` for the grant list plus create/update/delete mutations that invalidate it; exports `grantStatus(grant)` (`scheduled`/`active`/`ended`).
- `useBlogPosts.ts` — `useQuery` for the post list plus create/update/delete mutations that invalidate it; also exports `useWebsiteUpdate`. Detail in `docs/features/blog.md`.
- `useChallenges.ts` — local state; two effects refetch on page/status change and on a 500ms-debounced `searchTerm`; exposes `startNextWeek`/`deleteChallenge`/`updateChallengeStatus` (each refetches).
- `useRevenue.ts` — local state; loads total once, then daily/weekly/monthly on `period` change; `fetchRevenueByDateRange` for the custom range. `currencies` comes from the totals; `currency` is the selected one (first by default) and the period rows are returned filtered to it.
- `useTheme.ts` — wraps `themeStore`. `use-toast.ts` / `use-mobile.tsx` — stock shadcn hooks (kebab-case by shadcn convention).

## Types (`src/types/`)
Client-side API contract types, split by domain into sibling files and re-exported from
`index.ts` (a barrel — all consumers import from `@/types`): `auth.ts` (`User`, `UserEmailRow` — the six fields of an export row, `AuthResponse`,
`LoginRequest`), `blog.ts` (`BlogPost`, `BlogPostInput`), `pricingTier.ts` (`PricingTierGrant`, `GrantUser`, `GrantTier`, `GrantStatus` +Create/Update), `bingoCard.ts` (`BingoCard`/`BingoCardType`
+Create/Update), `common.ts` (`Theme`), `revenue.ts` (`RevenuePeriod` +
`Daily/Weekly/Monthly/DateRange/TotalRevenue` + `PaymentHistory*`), `challenge.ts`
(`ChallengeCategory`, `Challenge`/`ChallengeStatus`/`ChallengePlan` +organizer/pagination/response).
> **Drift vs `@healthbingo/domain` (known-issue #2):** these are **re-declared locally**, not imported
> from the domain package, and have diverged — timestamps are camelCase (`createdAt`/`updatedAt`) vs the
> domain's snake_case; `ChallengePlan` adds `'basic'` (absent from domain `CategoryPlan`); admin
> `ChallengeStatus` drops `'finish'` (keeps `'finishing'`). Reconcile incrementally.

## Components (`src/components`)
App-specific: `MainLayout`, `Sidebar`, `SortableTable` (reusable sortable/paginated table used by the
management pages), `CreateBingoCardModal`, `CreateAdminModal`, `BingoCardItem`, `SignIn`,
`BlogPostForm`, `RichTextEditor` (TipTap), `UpdateWebsiteDialog` (all three in `docs/features/blog.md`), `theme-provider`. Plus `ui/` = 50 vendored shadcn primitives
(**budget-exempt**, see `docs/conventions.md`).

## Stack notes
- Server state: TanStack Query available; forms: react-hook-form + zod. Path alias `@/*` → `src/*`.
- UI: Radix primitives + Tailwind (shadcn). `components.json` drives generation.
- **ESLint 9 flat config** (`eslint.config.js`) — differs from backend/mobile (ESLint 8).
- Scripts: `dev` (vite --host), `build`, `build:dev`, `lint`, `check` (`tsc -b`), `preview`.
  `check` participates in the root Turbo `check` fan-out.
- **No `Procfile`, no `start` script, no `serve` dependency** — all three were Heroku leftovers,
  removed 2026-08-05. Admin deploys to **Cloudflare Pages**, which builds `dist` and serves it
  statically over the host's own CDN; nothing runs a Node process. Don't reintroduce a `start`
  script without a runtime that actually needs one. See `docs/deployment.md`.

## Depends on
`apps/backend` REST API (runtime); `@healthbingo/domain` (currently only loosely — see drift note).
