# Module: web (`@healthbingo/web`)

Astro 5 + Tailwind marketing/landing website (healthbingo.com.au). Path: `apps/web`.

## Responsibilities
Public marketing site. The static pages **do not call the backend** and ship static HTML. Client-side
interactivity is almost entirely CSS-only (`<details>` for the mobile menu and FAQ accordions); the one
exception is a tiny inline `<script>` on the landing page that pauses the autoplaying hero reel when the
visitor has `prefers-reduced-motion: reduce`. The site additionally hosts a single serverless
**Cloudflare Pages Function** (`functions/`) that
relays the Sign in with Apple callback for the mobile app — see **Pages Functions** below.

## Config & data (`src/config`, `src/data`, `src/content.config.ts`)
| File | Exports / values | Code logic |
|---|---|---|
| `config/site.ts` | `SITE`, `STORE_LINKS`, `NAV_LINKS`, `FOOTER_LINKS` (all `as const`) | **Single source of truth for site-wide constants.** `SITE` holds name, canonical `url` (must stay in sync with `astro.config.mjs` `site`), `locale`/`lang` (`en-AU`), `tagline`, `description`, `legalName` (Blue Day Enterprises Pty Ltd), `supportEmail`, `ogImage`, and `social` (empty — TODO before launch). `STORE_LINKS` are **placeholder** App Store / Google Play URLs — the only place store URLs live. `NAV_LINKS`/`FOOTER_LINKS` drive Header/Footer. |
| `data/faqs.ts` | `Faq` interface (`{q, a: string[]}`), `FAQS: Faq[]` (17 entries) | Shared FAQ source. `a` is an array of paragraphs. Consumed by the landing teaser (first 3 via `.slice(0,3)`), the full `/faq` page, and FAQ JSON-LD (paragraphs joined with `\n\n`). Answer-first copy; must stay factually accurate (no invented features/stats). |
| `content.config.ts` | `collections = { blog }` | Astro 5 content layer. `blog` collection uses `glob({ pattern: '**/*.md', base: './src/content/blog' })` (filename-without-ext = slug). Zod `schema`: `title`, `description`, required `pubDate` (`z.coerce.date()`), optional `updatedDate`, `author` (default `'Health Bingo'`), `tags` (default `[]`), `draft` (default `false`). |
| `env.d.ts` | — | Astro ambient type reference. |

## Layout (`src/layouts/BaseLayout.astro`)
The HTML shell every page extends. **Imports:** `@fontsource/poppins` (400/500/600/700) +
`@fontsource/nunito` (400/700), `@/styles/global.css`, `SITE`, and the `Seo`/`Header`/`Footer`
components. **Props:** `title` (required), `description?`, `canonicalPath?`, `image?`,
`type?`, `jsonLd?`, `noindex?` — all forwarded to `<Seo {...props}/>`. Renders `<html lang={SITE.lang}>`,
charset/viewport/favicon/`theme-color` (#07901E), a "Skip to content" a11y link, `<Header/>`,
`<main id="main"><slot/></main>`, `<Footer/>`.

## Components (`src/components`)
| File | Props / values | Code logic |
|---|---|---|
| `Seo.astro` | Props `title`, `description=SITE.description`, `canonicalPath=Astro.url.pathname`, `image=SITE.ogImage`, `type='website'`, `jsonLd=[]`, `noindex=false` | Resolves `canonical` + `ogImage` to absolute URLs against `SITE.url`. Always emits an **Organization** JSON-LD block (name, legalName, logo, email; adds `sameAs` only if `SITE.social` non-empty), then spreads any page-supplied `jsonLd` after it. Renders title/description/canonical, optional `noindex` robots meta, Open Graph + Twitter card meta, and one `<script type="application/ld+json">` per JSON-LD block. |
| `Header.astro` | imports `Image` (`astro:assets`), `SITE`, `NAV_LINKS`, `STORE_LINKS`, `logo` (`@/assets/logo.png`) | Sticky translucent nav. Renders the brand `logo` via `<Image>`. Maps `NAV_LINKS` to desktop links + a "Download" CTA (`STORE_LINKS.appStore`, `data-cta="appstore-header"`). Mobile menu is a **CSS-only** `<details>/<summary>` (☰) — no JS — repeating the nav + a download CTA. |
| `Footer.astro` | imports `Image` (`astro:assets`), `SITE`, `NAV_LINKS`, `FOOTER_LINKS`, `icon` (`@/assets/icon.png`); `year = new Date().getFullYear()` | Brand `<Image>` icon + blurb + support mailto, an "Explore" column (`NAV_LINKS`), a "Company" column (`FOOTER_LINKS`), and a copyright line with the current `year` + `SITE.legalName`. |
| `StoreButtons.astro` | Props `context='cta'`, `class=''` | Renders App Store + Google Play badge links (inline SVG logos) to `STORE_LINKS`. `context` flows into `data-cta` attributes (`appstore-${context}`, `googleplay-${context}`) for analytics. TODO: swap for official badge images. |

## Pages (`src/pages`)
| Path | File | Code logic |
|---|---|---|
| `/` | `index.astro` | Landing page. The hero is an **autoplaying, muted, looping `<video id="hero-reel">`** served from `public/` (`<source src="/hero-reel.mp4">`, `poster="/hero-poster.png"`); a small inline `<script>` at the bottom of the page strips `autoplay` and pauses the reel when `prefers-reduced-motion: reduce` (the poster stays visible). Local `steps` + `features` arrays drive the "How it works" / "Features" grids; feature rows may carry an imported check icon (`assets/features/check-coral|navy|green.png`) rendered via `<Image>`. `faqs = FAQS.slice(0,3)` for the teaser. Includes a "Why it works" teaser section (after How it works, before Features) linking to `/why-it-works`. `jsonLd` = **MobileApplication** (free, iOS/ANDROID, install URLs) + **FAQPage** (teaser questions). Hero + CTA sections use `<StoreButtons>`. |
| `/why-it-works` | `why-it-works.astro` | Explains the behavioural-science rationale. Local `bingoMethod` array (5 rows: B/I/N/G/O — each with letter, name, "brain loves to…" line, body, paired `bg`/`text` colours, emoji) renders **The BINGO Method™** section. Intro + closing callout + `<StoreButtons context="why-it-works">` CTA. |
| `/faq` | `faq.astro` | Renders the full `FAQS` list as `<details>` accordions. `jsonLd` = **FAQPage** (all FAQs) + **BreadcrumbList**. |
| `/blog` | `blog/index.astro` | `getCollection('blog', ({data}) => !data.draft)` sorted by `pubDate` desc. `dateFmt` = `Intl.DateTimeFormat('en-AU', {dateStyle:'medium'})`. Renders post cards (tags, title link `/blog/${post.id}`, date). `jsonLd` = **Blog**. |
| `/blog/<slug>` | `blog/[...slug].astro` | `getStaticPaths` maps non-draft posts to `{params:{slug:post.id}, props:{post}}`. `render(post)` yields `<Content/>`. `jsonLd` = **BlogPosting** (adds `dateModified` only if `updatedDate` present) + **BreadcrumbList**. `type="article"`. Ends with a `<StoreButtons context="blog-post">` CTA. |
| `/support`, `/privacy`, `/terms`, `/community-guidelines`, `/delete-account`, 404 | `support.astro`, `privacy.astro`, `terms.astro`, `community-guidelines.astro`, `delete-account.astro`, `404.astro` | Static content pages: each renders its prose inside `BaseLayout` with a page-specific `title`/`description`. Privacy + Community Guidelines are full published policies; Terms is a draft. `/delete-account` is the **public account/data-deletion instructions page** required by the Google Play Data safety form (Account Deletion Requirement): it documents the in-app delete path (Profile → Delete Account → `DELETE /api/user/me`), the email-request fallback (`support@healthbingo.com.au`, 30-day action window), and what data is deleted vs. retained — this is the exact URL that must be entered in the Play Console Data safety form. No dynamic data or backend calls. |

## Pages Functions (`functions/`)
Cloudflare Pages Functions — file-based serverless routes deployed alongside the static site.

| File | Route | Code logic |
|---|---|---|
| `functions/auth/apple/callback.js` | `POST`/`GET` `/auth/apple/callback` | Sign in with Apple redirect relay for the mobile app's Android (web-OAuth) flow. `onRequestPost` reads Apple's `form_post` body (`id_token`, `code`, `state`, `user`), copies every field onto the request URL's query string, and returns a **303** redirect to the same URL (forcing a follow-up GET a WebView can read). `onRequestGet` returns a plain-text "Sign in complete" fallback. The path must exactly match the Apple Services ID `redirectUri` and the mobile app's `APPLE_REDIRECT_URI` (`https://healthbingo.com.au/auth/apple/callback`). |

## Assets
Two homes:
- **`src/assets/`** — imported through `astro:assets` `<Image>` for optimisation/hashing: `logo.png`
  (Header), `icon.png` (Footer + app mark), and `features/check-{coral,navy,green}.png` (feature-list
  check marks). `hero-app.png` was deleted 2026-08-05 — the landing hero switched to the `public/`
  video reel, leaving it unimported.
- **`public/`** — served verbatim at the site root (no processing): `hero-reel.mp4` + `hero-poster.png`
  (the landing hero video + its poster), `favicon.svg` (referenced by `BaseLayout`), `robots.txt`, and
  `llms.txt`. **`SITE.ogImage` reuses `/hero-poster.png`** as the Open Graph share image. It previously
  named `/og-default.png`, which was never added — every social share 404'd on its preview image
  (fixed 2026-08-05). Whatever `ogImage` names must exist in `public/`; a purpose-built share asset can
  replace the poster later as a one-line change.

## Stack notes
- Astro 5 + `@astrojs/tailwind` + `@astrojs/sitemap`; fonts via `@fontsource/*`. Path alias `@/*` → `src/*`.
- Content: blog is an Astro content collection; FAQ data is `src/data/faqs.ts`.
- Scripts: `dev` (`astro dev --host`), `build`, `preview`, `start`, `check` (`astro check`).

## Depends on
Nothing in the monorepo. Keep it decoupled.

> **Feature spec:** the site's behavior + copy rules are documented in
> `docs/features/marketing-website.md` (referenced by `src/config/site.ts` and `src/data/faqs.ts`).
