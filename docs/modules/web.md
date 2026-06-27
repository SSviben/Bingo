# Module: web (`@healthbingo/web`)

Astro 5 + Tailwind marketing/landing website (healthbingo.com.au). Path: `apps/web`.

## Responsibilities
Public marketing site. **Standalone — does not call the backend.**

## Pages (`src/pages`)
| Path | File |
|---|---|
| `/` | `index.astro` (landing) |
| `/faq` | `faq.astro` |
| `/support` | `support.astro` |
| `/privacy` | `privacy.astro` |
| `/terms` | `terms.astro` |
| `/blog` | `blog/index.astro` (listing) |
| `/blog/<slug>` | `blog/[...slug].astro` (post) |
| 404 | `404.astro` |

## Structure (`src/`)
`pages/`, `layouts/`, `components/`, `content/` (blog content collection),
`content.config.ts`, `data/faqs.ts`, `styles/`, `assets/`, `config/`, `env.d.ts`.

## Stack notes
- Astro 5 + `@astrojs/tailwind` + `@astrojs/sitemap`; fonts via `@fontsource/*`.
- Content: blog is an Astro content collection; FAQ data is `src/data/faqs.ts`.
- Scripts: `dev` (`astro dev --host`), `build`, `preview`, `start`, `check` (`astro check`).

## Depends on
Nothing in the monorepo. Keep it decoupled.
