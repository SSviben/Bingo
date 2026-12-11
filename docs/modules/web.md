# Module: web (`@healthbingo/web`)

Astro 5 + Tailwind marketing/landing website (healthbingo.com.au). Path: `apps/web`.

## Responsibilities
Public marketing site. The pages ship static HTML and **never call the backend from the browser**;
the only backend contact is the blog loader, which fetches posts during the build. Client-side
interactivity is almost entirely CSS-only (`<details>` for the mobile menu and FAQ accordions, `:target` for the Get-the-app panel); the one
exception is a tiny inline `<script>` on the landing page that pauses the autoplaying hero reel when the
visitor has `prefers-reduced-motion: reduce`. The site additionally hosts a single serverless
**Cloudflare Pages Function** (`functions/`) that
relays the Sign in with Apple callback for the mobile app — see **Pages Functions** below.

## Config & data (`src/config`, `src/data`, `src/content.config.ts`)
| File | Exports / values | Code logic |
|---|---|---|
| `config/site.ts` | `SOCIAL_LINKS`, `GET_APP_ANCHOR`, `SITE`, `STORE_LINKS`, `NAV_LINKS`, `FOOTER_LINKS` (all `as const`) | **Single source of truth for site-wide constants.** `SOCIAL_LINKS` is the ordered list of official profiles (`name`, `label`, `href`) — Instagram `@healthbingoapp`, then Facebook `Health Bingo`; it is declared first because `SITE.social` is derived from it (`SOCIAL_LINKS.map(l => l.href)`). `GET_APP_ANCHOR` (`'get-the-app'`) is the id of the Get-the-app panel and the fragment every "Get the app" link points at. `SITE` holds name, canonical `url` (must stay in sync with `astro.config.mjs` `site`), `locale`/`lang` (`en-AU`), `tagline`, `description`, `legalName` (Blue Day Enterprises Pty Ltd), `supportEmail`, `ogImage`, and `social`. `STORE_LINKS` are the App Store / Google Play listing URLs — the only place store URLs live. `NAV_LINKS`/`FOOTER_LINKS` drive Header/Footer. |
| `data/faqs.ts` | `Faq` interface (`{q, a: string[]}`), `FAQS: Faq[]` (18 entries) | Shared FAQ source. `a` is an array of paragraphs. Consumed by the landing teaser (first 3 via `.slice(0,3)`), the full `/faq` page, and FAQ JSON-LD (paragraphs joined with `\n\n`). Answer-first copy; must stay factually accurate (no invented features/stats). |
| `content.config.ts` | `collections = { blog }` | Astro 5 content layer. The `blog` collection's `loader` is `loadBlogPosts` (entry `id` = slug). Zod `schema`: `title`, `description`, required `pubDate` (`z.coerce.date()`), optional `updatedDate`, `author` (default `'Health Bingo'`), `tags` (default `[]`), optional `coverImage`, `html`. |
| `lib/blog.ts` | `loadBlogPosts()` | Build-time fetch of published posts from `BLOG_API_URL` and mirroring of their images into `public/blog-media/`. Full logic in `docs/features/blog.md`. |
| `env.d.ts` | — | Astro ambient type reference. |

## Layout (`src/layouts/BaseLayout.astro`)
The HTML shell every page extends. **Imports:** `@fontsource/poppins` (400/500/600/700) +
`@fontsource/nunito` (400/700), `@/styles/global.css`, `SITE`, and the `Seo`/`Header`/`Footer`
components. **Props:** `title` (required), `description?`, `canonicalPath?`, `image?`,
`type?`, `jsonLd?`, `noindex?` — all forwarded to `<Seo {...props}/>`. Renders `<html lang={SITE.lang}>`,
charset/viewport/favicon/`theme-color` (#07901E), a "Skip to content" a11y link, `<Header/>`,
`<main id="main"><slot/></main>`, `<Footer/>`, then `<GetAppPanel/>` as the last child of `<body>`
(it must sit outside `<Header>` — see its row below).

## Components (`src/components`)
| File | Props / values | Code logic |
|---|---|---|
| `Seo.astro` | Props `title`, `description=SITE.description`, `canonicalPath=Astro.url.pathname`, `image=SITE.ogImage`, `type='website'`, `jsonLd=[]`, `noindex=false` | Resolves `canonical` + `ogImage` to absolute URLs against `SITE.url`. Always emits an **Organization** JSON-LD block (name, legalName, logo, email; adds `sameAs` only if `SITE.social` non-empty), then spreads any page-supplied `jsonLd` after it. Renders title/description/canonical, optional `noindex` robots meta, Open Graph + Twitter card meta, and one `<script type="application/ld+json">` per JSON-LD block. |
| `Header.astro` | imports `Image` (`astro:assets`), `SITE`, `NAV_LINKS`, `GET_APP_ANCHOR`, `logo` (`@/assets/logo.png`) | Sticky translucent nav. Renders the brand `logo` via `<Image>`. Maps `NAV_LINKS` to desktop links + a "Get the app" CTA linking to `#get-the-app` (`data-cta="get-the-app-header"`), which opens `GetAppPanel` on the current page. Mobile menu is a **CSS-only** `<details>/<summary>` (☰) — no JS — repeating the nav + the same "Get the app" link (`data-cta="get-the-app-mobilemenu"`). The header links to no store directly. |
| `GetAppPanel.astro` | imports `QRCode` (`qrcode`), `StoreButtons`, `GET_APP_ANCHOR`, `SITE`; `qrSvg` = build-time SVG string | The "Get Health Bingo" panel, rendered once per page by `BaseLayout`. **Opens with no JavaScript:** the root `<div id="get-the-app">` is `hidden` and becomes `flex` through Tailwind's `target:` variant (CSS `:target`), so any link to `#get-the-app` opens it and any URL ending in that fragment loads with it open. Closing is a link to `#_`, a fragment that matches no element — the target clears and the page does not scroll; there are two such links, the ✕ button and a full-screen backdrop behind the card (`tabindex="-1"`). The root is `position: fixed` at `z-[60]`, above the header's `z-50`. It lives in `BaseLayout` rather than `Header` because the header's `backdrop-blur` makes it the containing block for fixed descendants, which would confine the overlay to the 64px header. Contents, top to bottom: heading, "Free to download. Players always join free.", `<StoreButtons context="get-the-app" platforms>`, the two prompts naming the app's **Join a Challenge** / **Host a Challenge** buttons (labels must match `apps/mobile` `ChallengesList.tsx`), and — `md` and up only — a QR code captioned "Scan to get Health Bingo on your phone". The QR is generated at build time by `QRCode.toString(url, {type:'svg', margin:0})` and inlined with `set:html`; it encodes `SITE.url + '/#get-the-app'`, so a phone that scans it lands on the home page with this panel open and picks its store there. Being fragment-based, opening adds a history entry (Back closes it) and Esc does not close it. |
| `Footer.astro` | imports `Image` (`astro:assets`), `SITE`, `NAV_LINKS`, `FOOTER_LINKS`, `SOCIAL_LINKS`, `icon` (`@/assets/icon.png`); `year = new Date().getFullYear()`; `socialIcons` (inline SVG inner markup keyed by `SOCIAL_LINKS[].name`) | Five-column grid at `lg` (brand spans two): brand `<Image>` icon + blurb + support mailto, an "Explore" column (`NAV_LINKS`), a "Company" column (`FOOTER_LINKS`), and a **"Follow Health Bingo"** column mapping `SOCIAL_LINKS` to `icon + "Name · label"` links (new tab, `data-cta="follow-{name}-footer"`). A profile added to `SOCIAL_LINKS` needs a matching `socialIcons` entry. Then a copyright line with the current `year` + `SITE.legalName`. |
| `StoreButtons.astro` | Props `context='cta'`, `class=''`, `platforms=false` | Renders App Store + Google Play badge links (inline SVG logos) to `STORE_LINKS`. `context` flows into `data-cta` attributes (`appstore-${context}`, `googleplay-${context}`) for analytics. `platforms` swaps each badge's small top line ("Download on the" / "Get it on") for the device it serves ("iPhone" / "Android") — used by `GetAppPanel`. TODO: swap for official badge images. |

## Pages (`src/pages`)
| Path | File | Code logic |
|---|---|---|
| `/` | `index.astro` | Landing page. The hero is an **autoplaying, muted, looping `<video id="hero-reel">`** served from `public/` (`<source src="/hero-reel.mp4">`, `poster="/hero-poster.png"`); a small inline `<script>` at the bottom of the page strips `autoplay` and pauses the reel when `prefers-reduced-motion: reduce` (the poster stays visible). Local `steps` + `features` arrays drive the "How it works" / "Features" grids; feature rows may carry an imported check icon (`assets/features/check-coral|navy|green.png`) rendered via `<Image>`. `faqs = FAQS.slice(0,3)` for the teaser. Includes a "Why it works" teaser section (after How it works, before Features) linking to `/why-it-works`. `jsonLd` = **MobileApplication** (free, iOS/ANDROID, install URLs) + **FAQPage** (teaser questions). Hero + CTA sections use `<StoreButtons>`. |
| `/why-it-works` | `why-it-works.astro` | Explains the behavioural-science rationale. Local `bingoMethod` array (5 rows: B/I/N/G/O — each with letter, name, "brain loves to…" line, body, paired `bg`/`text` colours) renders **The BINGO Method™** section: each row is the large letter in a fixed-width column, a vertical rule in the row's text colour (`border-current`), then name / brain line / body at `text-base`–`text-lg`. Rows carry no icon. Intro + closing callout + `<StoreButtons context="why-it-works">` CTA. |
| `/faq` | `faq.astro` | Renders the full `FAQS` list as `<details>` accordions. `jsonLd` = **FAQPage** (all FAQs) + **BreadcrumbList**. |
| `/blog` | `blog/index.astro` | `getCollection('blog')` sorted by `pubDate` desc (the API returns published posts only). `dateFmt` = `Intl.DateTimeFormat('en-AU', {dateStyle:'medium'})`. Renders post cards (cover image when set, tags, title link `/blog/${post.id}`, date). `jsonLd` = **Blog**. |
| `/blog/<slug>` | `blog/[...slug].astro` | `getStaticPaths` maps every post to `{params:{slug:post.id}, props:{post}}`. The body is `post.data.html` printed with `set:html`. `coverImage`, when set, is shown above the body, passed to the layout as the share `image`, and added to the JSON-LD. `jsonLd` = **BlogPosting** (adds `dateModified` only if `updatedDate` present) + **BreadcrumbList**. `type="article"`. After the body, inside the same prose block, every post gets a closing line — "For more healthy habit ideas and challenge inspiration, follow Health Bingo on Instagram or Facebook." — whose two links come from `SOCIAL_LINKS` (destructured in order as `[instagram, facebook]`; `data-cta="follow-{name}-blog-post"`). It is in the template, not the post body, so new posts get it automatically. Ends with a `<StoreButtons context="blog-post">` CTA. |
| `/support`, `/privacy`, `/terms`, `/community-guidelines`, `/delete-account`, 404 | `support.astro`, `privacy.astro`, `terms.astro`, `community-guidelines.astro`, `delete-account.astro`, `404.astro` | Static content pages: each renders its prose inside `BaseLayout` with a page-specific `title`/`description`. Privacy, Terms of Service + Community Guidelines are full published policies. `/delete-account` is the **public account/data-deletion instructions page** required by the Google Play Data safety form (Account Deletion Requirement): it documents the in-app delete path (Profile → Delete Account → `DELETE /api/user/me`), the email-request fallback (`support@healthbingo.com.au`, 30-day action window), and what data is deleted vs. retained — this is the exact URL that must be entered in the Play Console Data safety form. No dynamic data or backend calls. |

## Pages Functions (`functions/`)
Cloudflare Pages Functions — file-based serverless routes deployed alongside the static site.

| File | Route | Code logic |
|---|---|---|
| `functions/auth/apple/callback.js` | `POST`/`GET` `/auth/apple/callback` | Sign in with Apple redirect relay for the mobile app's Android (web-OAuth) flow. `onRequestPost` reads Apple's `form_post` body (`id_token`, `code`, `state`, `user`), copies every field onto the request URL's query string, and returns a **303** redirect to the same URL (forcing a follow-up GET a WebView can read). `onRequestGet` returns a plain-text "Sign in complete" fallback. The path must exactly match the Apple Services ID `redirectUri` and the mobile app's `APPLE_REDIRECT_URI` (`https://healthbingo.com.au/auth/apple/callback`). |

## Assets
Two homes:
- **`src/assets/`** — imported through `astro:assets` `<Image>` for optimisation/hashing: `logo.png`
  (Header), `icon.png` (Footer + app mark), and `features/check-{coral,navy,green}.png` (feature-list
  check marks). The landing hero is the `public/` video reel, not an imported image.
- **`public/`** — served verbatim at the site root (no processing): `hero-reel.mp4` + `hero-poster.png`
  (the landing hero video + its poster), `favicon.svg` (referenced by `BaseLayout`), `robots.txt`, and
  `llms.txt`. **`SITE.ogImage` reuses `/hero-poster.png`** as the Open Graph share image. **Whatever
  `ogImage` names must exist in `public/`** — it once named a file that was never added, and every
  social share 404'd its preview silently. A purpose-built share asset can replace the poster later as
  a one-line change.

## Stack notes
- Astro 5 + `@astrojs/tailwind` + `@astrojs/sitemap`; fonts via `@fontsource/*`. Path alias `@/*` → `src/*`.
- `qrcode` (+ `@types/qrcode`) runs at build time only, in `GetAppPanel.astro`; nothing from it ships to the browser.
- Content: blog is an Astro content collection loaded from the API at build time; FAQ data is `src/data/faqs.ts`.
- Scripts: `dev` (`astro dev --host`), `build`, `preview`, `start`, `check` (`astro check`).

## Depends on
`apps/backend` at **build time only**, for the blog (`GET /api/blog/posts`, `GET /api/blog/media/*`).
Nothing at runtime. Keep it that way.

> **Feature spec:** the site's behavior + copy rules are documented in
> `docs/features/marketing-website.md` (referenced by `src/config/site.ts` and `src/data/faqs.ts`).
