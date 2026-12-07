# Feature: Marketing website (`apps/web`)

The public marketing/landing site at **healthbingo.com.au** — an Astro 5 static site whose job is to
explain the product, answer common questions, host a blog, and drive App Store / Google Play
installs. The rendered pages never call the backend and ship zero client JavaScript (the only
interactivity — the mobile menu and FAQ/blog accordions via `<details>`, the Get-the-app panel via
`:target` — is CSS-only). The one
server-side piece is a **Cloudflare Pages Function** at `functions/auth/apple/callback.js` that
relays the mobile app's Sign in with Apple redirect (see §6).

This doc is the canonical reference for the site's behavior and, importantly, its **copy rules**.
`apps/web/src/config/site.ts` and `apps/web/src/data/faqs.ts` point here; keep them in sync with it.

## Overview

Static HTML generated at build time from `.astro` pages + Markdown blog content. Every page extends
one layout (`BaseLayout`) and emits SEO meta + JSON-LD via `Seo.astro`. All brand constants, nav,
store links, and FAQ copy come from **two single-source files** (`config/site.ts`, `data/faqs.ts`) so
that a change in one place updates the whole site.

## 1. Pages & routes

| Route | File | What it shows |
|---|---|---|
| `/` | `pages/index.astro` | Hero + "How it works" (5 steps) + "Why it works" teaser + "Features" (6 cards) + FAQ teaser (first 3) + final CTA. |
| `/why-it-works` | `pages/why-it-works.astro` | The BINGO Method™ explainer (5 rows: Belonging, Incentives, Novelty, Goals, Ownership) + CTA. |
| `/faq` | `pages/faq.astro` | The full `FAQS` list as accordions + a support CTA. |
| `/blog` | `pages/blog/index.astro` | Card grid of non-draft posts, newest first. |
| `/blog/<slug>` | `pages/blog/[...slug].astro` | A rendered Markdown post + install CTA. `slug` = the post filename. |
| `/support`, `/privacy`, `/terms`, `/community-guidelines` | `pages/*.astro` | Static content pages (support contact, legal, community rules). |
| 404 | `pages/404.astro` | Not-found page. |

Nav is data-driven: `NAV_LINKS` (header + footer "Explore") and `FOOTER_LINKS` (footer "Company")
live in `config/site.ts`. Adding a nav item is a one-line edit there. `NAV_LINKS` order: How it works,
Why it works, Features, FAQ, Blog. `FOOTER_LINKS`: Support, Community Guidelines, Privacy, Terms.

## 2. Content & copy (source of truth + accuracy rules)

- **Site constants** — `config/site.ts` (`SITE`): name, canonical `url`, locale/lang (`en-AU`),
  tagline, description, `legalName` (Blue Day Enterprises Pty Ltd), `supportEmail`, `ogImage`,
  `social`. **`SITE.url` must stay in sync with `astro.config.mjs` `site`** (used for sitemap +
  absolute URLs).
- **FAQ** — `data/faqs.ts` (`FAQS: Faq[]`, where `Faq.a` is `string[]` — one entry per paragraph).
  Shared by the landing teaser (`FAQS.slice(0, 3)`), the `/faq` page (all), and the FAQ JSON-LD on
  both. Renderers map `a` to a stack of `<p>` blocks; the JSON-LD joins paragraphs with `\n\n`.
  Wording is **answer-first**. Multi-paragraph answers cover Host/Player roles, plan tiers
  (Free/Premium/Pro), badges, weight-loss privacy, themes, and challenge lifecycle.
- **Blog** — Markdown in `src/content/blog/*.md`, loaded via the `blog` content collection
  (`content.config.ts`). Frontmatter schema: `title`, `description`, `pubDate` (required),
  `updatedDate?`, `author` (default `'Health Bingo'`), `tags` (default `[]`), `draft` (default
  `false`). Draft posts are excluded from `/blog` and from `getStaticPaths`.
  **Renaming a post changes its URL** (the slug is the filename) and nothing redirects the old
  one — the site has no `_redirects` file.
- **Terminology** — the site says "health", never "wellness" (the client's positioning: the
  wellness industry is a narrower market). Applies to page copy, blog text, tags, slugs and
  `public/llms.txt`.

> **Copy accuracy is a hard rule.** All marketing copy (features, FAQ answers, plan claims) must
> describe the product as it actually behaves — **no invented features, stats, or promises**. In
> particular the pricing/plan story must match `@healthbingo/domain` `plan.ts` (free to download/join;
> only a Premium/Pro **organizer** pays, and it is a **one-time** fee, never a subscription; invited
> players never pay). When product behavior changes, update the copy here-referenced files.

## 3. SEO & structured data (`components/Seo.astro`)

`BaseLayout` forwards page props to `Seo.astro`, which:
- Resolves `canonical` + `og:image` to absolute URLs against `SITE.url`.
- Emits title/description/canonical, optional `noindex` robots meta, Open Graph + Twitter Card meta.
- **Always** emits an `Organization` JSON-LD block (name, legalName, logo, email; adds `sameAs` only
  when `SITE.social` is non-empty), then appends any page-supplied `jsonLd` blocks.

Per-page JSON-LD:
| Page | JSON-LD blocks |
|---|---|
| `/` | `MobileApplication` (free, iOS/ANDROID, install URLs) + `FAQPage` (teaser questions). |
| `/faq` | `FAQPage` (all) + `BreadcrumbList`. |
| `/blog` | `Blog`. |
| `/blog/<slug>` | `BlogPosting` (adds `dateModified` only if `updatedDate` set) + `BreadcrumbList`; `og:type=article`. |

`public/robots.txt`, `public/llms.txt`, and `@astrojs/sitemap` (driven by `astro.config.mjs` `site`)
round out discoverability.

## 4. Layout & components

- `layouts/BaseLayout.astro` — HTML shell: fonts (`@fontsource/poppins` + `nunito`), global CSS,
  charset/viewport/favicon/`theme-color`, a "Skip to content" a11y link, `<Header/>`,
  `<main id="main"><slot/></main>`, `<Footer/>`. Props (`title` required, `description`,
  `canonicalPath`, `image`, `type`, `jsonLd`, `noindex`) pass straight to `Seo`.
- `components/Header.astro` — sticky nav from `NAV_LINKS` + a **Get the app** CTA; CSS-only
  `<details>` mobile menu.
- `components/GetAppPanel.astro` — the panel "Get the app" opens, on every page (§5).
- `components/Footer.astro` — brand blurb, support mailto, Explore/Company link columns, a
  **Follow Health Bingo** column (`SOCIAL_LINKS`), dynamic `© {year}` + `legalName`.
- `components/StoreButtons.astro` — App Store + Google Play badge links to `STORE_LINKS`; a `context`
  prop flows into `data-cta` attributes for analytics.

## 5. Store links, CTAs & analytics

- `STORE_LINKS` (`config/site.ts`) is the **only** place the App Store / Google Play URLs live — swap
  there and every CTA updates.
- **Get the app** (header button + mobile-menu link) does not go to a store. It links to
  `#get-the-app`, which opens the panel on the same page so iPhone and Android visitors each choose
  their store. The panel holds, in order: "Get Health Bingo", "Free to download. Players always join
  free.", the two store badges labelled iPhone / Android, the "Invited by a friend?" and "Starting
  your own?" prompts, and on desktop widths a QR code ("Scan to get Health Bingo on your phone")
  pointing at `https://www.healthbingo.com.au/#get-the-app` — i.e. the same panel on the phone, not
  a single store. Mechanism in `docs/modules/web.md` (`GetAppPanel.astro`).
- Every install CTA carries a `data-cta="{appstore|googleplay}-{context}"` attribute (`hero`,
  `footer-cta`, `blog-post`, `faq`, `why-it-works`, `get-the-app`); the links that open the panel
  carry `get-the-app-header` / `get-the-app-mobilemenu`; social links carry
  `follow-{instagram|facebook}-{footer|blog-post}` — so clicks can be attributed by placement.
- **Social profiles** — `SOCIAL_LINKS` (`config/site.ts`) is the only place they live: Instagram
  `https://www.instagram.com/healthbingoapp/`, Facebook
  `https://www.facebook.com/profile.php?id=61595081087385` (the page has no vanity handle). It feeds
  the footer column, the closing line of every blog post, and `Organization.sameAs`.

## 6. Sign in with Apple callback (Pages Function)
`functions/auth/apple/callback.js` is a Cloudflare Pages Function (not part of the static build) that
supports the mobile app's Android web-OAuth Apple sign-in flow:
- **`onRequestPost`** — Apple `form_post`s the auth result (`id_token`, `code`, `state`, `user`) to
  this URL. A WebView cannot read a POST body, so the handler copies every form field onto the request
  URL's query string and returns a **303** redirect to the same URL, forcing a follow-up GET whose
  params the `@invertase/react-native-apple-authentication` Android SDK can read.
- **`onRequestGet`** — plain-text "Sign in complete" fallback (rarely shown; the SDK closes the
  in-app browser as soon as it sees the redirectUri).
- The route path must exactly match the Apple Services ID `redirectUri` and the mobile app's
  `APPLE_REDIRECT_URI` (`https://healthbingo.com.au/auth/apple/callback`).

## Edge cases
- **Draft posts** never render (filtered in both `/blog` and `getStaticPaths`).
- **`updatedDate`** only appears in `BlogPosting` JSON-LD when present.
- **`SITE.social` empty** ⇒ `Organization.sameAs` is omitted rather than emitted empty.
- **No JS fallback:** menus/accordions rely on native `<details>` and the Get-the-app panel on CSS
  `:target`, so the site is fully usable with JS disabled.
- **Get-the-app panel from the mobile menu:** the `<details>` menu stays open underneath the panel
  and is still open when the panel closes.

## Implementation files
- Config/data: `src/config/site.ts` (`SITE`, `STORE_LINKS`, `SOCIAL_LINKS`, `GET_APP_ANCHOR`, `NAV_LINKS`, `FOOTER_LINKS`),
  `src/data/faqs.ts` (`FAQS`), `src/content.config.ts` (`blog` collection schema).
- Layout/components: `src/layouts/BaseLayout.astro`, `src/components/{Seo,Header,Footer,StoreButtons,GetAppPanel}.astro`.
- Pages: `src/pages/index.astro`, `faq.astro`, `blog/index.astro`, `blog/[...slug].astro`,
  `why-it-works.astro`, `support.astro`, `privacy.astro`, `terms.astro`, `community-guidelines.astro`,
  `404.astro`.
- Pages Function: `functions/auth/apple/callback.js` (Sign in with Apple redirect relay — §6).
- Content: `src/content/blog/*.md`. Static assets: `src/assets/*`, `public/*`. Feature-card icons live
  in `src/assets/features/check-{coral,navy,green}.png`, imported in `index.astro` and rendered via
  Astro `<Image>`; cards without a supplied icon fall back to a colored CSS `✓` badge (`f.icon: null`).
  [UNKNOWN — needs verification] sky, violet, and gold feature icons are not yet supplied.
- Build config: `astro.config.mjs` (`site`, tailwind, sitemap), `tailwind.config.mjs`.

See also the module-level file reference in `docs/modules/web.md`.

## Config
- `astro.config.mjs` `site` **must equal** `SITE.url` (`https://www.healthbingo.com.au`).
- **Still to do:** the official App Store / Google Play badge images in `StoreButtons.astro` (the
  badges are drawn in CSS + inline SVG). `SITE.ogImage` now points at the existing
  `/hero-poster.png`; swapping in a purpose-built share image is optional polish, not a blocker.
- **Legal pages:** `privacy.astro` holds the **full published Privacy Policy** (19 numbered sections,
  effective 9 July 2026, operator "Blue Day Enterprises", ABN 80 144 675 909) and links its §8
  content-moderation clause to `/community-guidelines`. `community-guidelines.astro` holds the **full
  published Community Guidelines** (11 numbered sections, effective 9 July 2026). Both are linked from
  the footer "Company" column via `FOOTER_LINKS`. `terms.astro` holds the **full published Terms of
  Service** (24 numbered sections, operator "Blue Day Enterprises Pty Ltd", ACN 144 675 909; no
  effective date shown — the client's document gives none). Every mention of the Privacy Policy
  or Community Guidelines that names the document links to `/privacy` / `/community-guidelines`,
  and every support address is a `mailto:` built from `SITE.supportEmail`. The page is 262 lines
  of prose, one paragraph per line. The mobile registration screen links here and to `/privacy`
  (`TERMS_URL` / `PRIVACY_URL`).
