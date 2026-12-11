# Feature: Blog (admin-managed)

Blog posts are written in the admin dashboard, stored in Postgres, and published to the marketing
website as static pages. The website is still fully static: it reads the posts from the API **at
build time**, and an admin starts a Cloudflare Pages rebuild from the dashboard when the changes
should go live.

```
admin (Blog page) ──REST──▶ backend ──▶ blog_posts (Postgres) + blog/* (S3 images)
                               │
                               └─POST deploy hook──▶ Cloudflare Pages rebuilds web   (on "Update Website")
                                                        │
web build: content loader ──GET /api/blog/posts────────┘  (+ downloads each image into the build)
```

## Behaviour

- **Draft / published.** A post is a draft until **Publish** is pressed. Drafts exist only in admin.
  `published_at` is set the first time a post is published and never changes afterwards, so
  unpublishing and republishing keeps the original date. A published post can be edited in place
  (**Save changes**) or returned to draft (**Unpublish**).
- **Nothing goes live until the website is updated.** Saving, publishing, unpublishing or deleting
  only changes the database. The site changes when an admin starts a rebuild, which they can do two
  ways: the **Update Website** button on the Blog page, or the **Update the website now?** popup.
  The popup appears after every save that affects the site (the post is published before or after
  the save) and after deleting a published post; **Later** skips it, so several edits can go out in
  one rebuild. Saving or deleting a draft shows no popup. A rebuild normally takes 1–3 minutes and
  always publishes the whole current state, not one post.
- **Admin cannot tell whether the site is behind.** Nothing records that a change is waiting for a
  rebuild; after **Later**, the reminder is the text on the Blog page.
- **Web address (slug).** `/blog/<slug>`. Left empty on create, it is derived from the title
  (`slugify`: lowercase, accents stripped, every other run of characters → `-`, max 120). It is
  unique; a clash is refused with 409. It stays editable, and **changing it on a published post
  breaks every link already shared** — the site has no redirects (the form warns about this).
- **Summary** (`description`, max 300) feeds the blog card, the `<meta description>` and the social
  preview text.
- **Tags** are free text, at most 10; the blog index shows the first two.
- **Cover image** (optional) is shown on the blog card, at the top of the post, and is the post's
  `og:image` / `twitter:image` and `BlogPosting.image`. Without one the site-wide `SITE.ogImage` is
  used for previews.
- **Body** is rich text (headings 2–3, bold, italic, lists, quote, links, images). It is stored as
  sanitised HTML — see *Sanitising*.
- **Deleting** a post removes the row; a published post disappears from the site on the next build.
  Its images stay in S3 (nothing deletes `blog/*` objects).
- **Terminology rule** from `features/marketing-website.md` §2 still applies to blog text: "health",
  never "wellness". Nothing enforces it in code.

## Images

Images live in the private S3 bucket under `blog/<uuid>.<ext>` (JPG, PNG, WebP, GIF; 15 MB limit from
`middleware/upload.ts`). The bucket is not public, so there are two ways an image is served:

- **In admin** — `GET /api/blog/media/<file>` answers **302** to a one-hour presigned S3 URL. The
  route is public (an `<img>` cannot send a bearer token) and exempt from the global rate limiter;
  it only resolves names matching `BLOG_MEDIA_FILE` under the `blog/` prefix, so it cannot be used to
  read avatars or chat images.
- **On the website** — the build downloads every referenced image through that same route into
  `apps/web/public/blog-media/` (gitignored), and rewrites the references to `/blog-media/<file>`.
  Visitors therefore load images from Cloudflare as static files; the live site never calls the API.

**Stored form is host-independent.** In the database, `cover_image` and every `<img src>` in `body`
hold the path `/api/blog/media/<file>` with no host. The backend strips any host on save
(`stripMediaHost`); admin adds its `API_BASE_URL` back when displaying (`mediaUrl`, `withMediaHost`).
This is why a change of API hostname needs no data migration.

Pasted images (from Word or a web page) are **not** uploaded: the editor drops base64 images and the
sanitiser removes any `<img>` left without a usable `src`. Images go in through the toolbar button.

## Sanitising

`sanitizePostBody` (backend, on every create/update) runs `sanitize-html` with an allow-list: tags
`p br hr h2 h3 h4 strong b em i u s blockquote ul ol li a img code pre`; attributes `href target rel`
on links and `src alt title width height` on images; schemes `http`, `https`, `mailto`. Scripts,
event handlers, inline styles, `javascript:` links and `data:` images are removed. The website prints
the stored HTML with `set:html`, so this allow-list is the only thing between the editor and the
public page — widen it deliberately.

## Website rebuild

`POST /api/blog/admin/rebuild` → `requestWebRebuild()` POSTs to `env.webDeployHookUrl`
(`WEB_DEPLOY_HOOK_URL`, a Cloudflare Pages deploy hook — setup in `deployment.md` § *Blog
publishing*) and reports one of three outcomes: `requested` (202), `not_configured` (the variable is
unset → **409**) or `failed` (Cloudflare refused or was unreachable → **424**, cause logged). Both
failures are 4xx on purpose: `errorHandler` replaces every 5xx message with "Internal Server Error"
outside development, and the admin toast has to say what went wrong. A 202 means Cloudflare accepted
the request, **not** that the build succeeded — a failed build is only visible in Cloudflare.

The web build reads `BLOG_API_URL` (the backend origin, no `/api`). `loadBlogPosts` behaviour:

| Situation | Result |
|---|---|
| `BLOG_API_URL` set, API answers | Posts + images loaded. |
| `BLOG_API_URL` set, API or an image fails | Build **fails**; Cloudflare keeps serving the previous deploy. |
| `BLOG_API_URL` unset on Cloudflare Pages (`CF_PAGES` set) | Build **fails** — a missing variable must not publish an empty blog. |
| `BLOG_API_URL` unset elsewhere (local dev, CI `check`/`build`) | Warning, blog built with **no posts**. |

## Implementation files

### Domain — `packages/domain/src/blogPost.ts`
`BlogPostAttributes` (the row) and `BlogPostCreationAttributes` (everything except `id` and the
timestamps). Consumed by the backend model and service.

### Backend
- **`database/migrations/039-create-blog-posts.js`** — creates `blog_posts` (`data-model.md`).
- **`database/migrations/040-seed-blog-posts.js`** + **`database/seed-data/blogPosts.json`** — inserts
  the three posts that were Markdown files in `apps/web` (same slugs, so their URLs are unchanged),
  as published, dated by their original publish date. Ids come from `crypto.randomUUID()`; `down`
  deletes by slug. It is a migration, not a seeder, because Heroku's release phase runs migrations
  only.
- **`database/models/BlogPost.ts`** — Sequelize model, `underscored`, table `blog_posts`.
- **`services/database.service/blogPost.service.ts`** — `listBlogPosts` (all, newest created first),
  `listPublishedBlogPosts` (`draft: false`, newest `published_at` first), `getBlogPostById`,
  `getBlogPostBySlug`, `createBlogPost`, `updateBlogPost`, `deleteBlogPost`. No logic beyond the query.
- **`services/blog.service.ts`** — imports `axios` (deploy hook), `sanitize-html`, `env`.
  `BLOG_MEDIA_PATH` (`/api/blog/media/`) and `BLOG_MEDIA_FILE` (the only file names the media route
  serves) are the single definition of the media URL shape. `stripMediaHost(value)` removes
  `http(s)://host` in front of every media path. `sanitizePostBody(html)` strips hosts, then
  sanitises. `slugify(title)`. `requestWebRebuild()` (outcomes above; never throws).
- **`services/s3.service.ts`** — `uploadBlogImageToS3(file)` maps the MIME type to an extension
  (`null` for an unsupported type), writes `blog/<uuid>.<ext>` and returns the bare file name. The
  extension matters: Cloudflare Pages picks the `Content-Type` of the mirrored copy from it.
- **`controllers/blog.controller.ts`** — `getPublishedPosts` (public), `getAllPosts`, `createPost`,
  `updatePost`, `deletePost`, `rebuildWebsite`. Create: slug from body or title → 400 if empty, 409 if taken; `draft`
  defaults to `true`; `published_at = now` only when created published. Update: 404 if missing; 409
  if the new slug belongs to another post; `published_at` is set only when the post becomes
  published and has none. None of the
  writes touches the website; `rebuildWebsite` maps the `requestWebRebuild` outcome to 202/409/424.
- **`controllers/blogMedia.controller.ts`** — `uploadPostImage` (multipart field `image`; 400 if
  missing or an unsupported type; returns `{ path }`), `getMedia` (404 unless the name matches
  `BLOG_MEDIA_FILE`; sets `Cross-Origin-Resource-Policy: cross-origin` because Helmet's default
  `same-origin` would block the admin's cross-origin `<img>`; `Cache-Control: no-store` because the
  redirect target expires).
- **`schemas/blog.schema.ts`** — `createBlogPostSchema` (title, description, body required),
  `updateBlogPostSchema` (same fields, all optional, at least one). `draft` is a strict boolean.
- **`routes/blog.route.ts`** — public `GET /posts`, `GET /media/:file`; an inner router mounted at
  `/admin` behind `authMiddleware` + `requireUserRole([ADMIN])` (posts CRUD, `/images`, `/rebuild`).
- **`middleware/rateLimiter.ts`** — `skip` for paths under `/api/blog/media/`: one website build
  downloads every blog image from a single IP and would otherwise exhaust the 100-request window.
- **`config/env.ts`** — `webDeployHookUrl`.

### Admin
- **`types/blog.ts`** — `BlogPost` (API row, dates as strings), `BlogPostInput` (form payload).
- **`services/blogService.ts`** — `blogService` (`getPosts`, `createPost`, `updatePost`, `deletePost`,
  `uploadImage(file)` → stored path, `rebuildWebsite()`) plus the two display helpers `mediaUrl(path)` and
  `withMediaHost(html)`.
- **`lib/apiClient.ts`** — sends no `Content-Type` when the body is `FormData`, so the browser adds
  the multipart boundary; caller-supplied `headers` are merged with the auth header.
- **`hooks/useBlogPosts.ts`** — TanStack Query: one `['blog-posts']` list query; create/update/delete
  mutations invalidate it. Both blog pages share the cache, so the editor finds its post in the list.
  Also exports `useWebsiteUpdate()` → `{ updateWebsite, isUpdating }`: a mutation over
  `blogService.rebuildWebsite` that toasts the result itself and never rejects, so callers just await it.
- **`pages/BlogManagement.tsx`** (`/blog`) — table of all posts (title + address, tags, Draft/Published
  pill, dates), **Update Website**, **New Post**, Edit, Delete (the confirm text differs for a
  published post; deleting one opens `UpdateWebsiteDialog`).
- **`pages/BlogPostEditor.tsx`** (`/blog/new`, `/blog/:id`) — resolves the post from the list by id,
  renders `BlogPostForm` (keyed by post id so state resets between posts), saves through the hook,
  then either opens `UpdateWebsiteDialog` (the save affects the site; closing it returns to the list)
  or toasts "Draft saved" and returns to the list. While the dialog is open the form is disabled and
  the "no longer exists" check is suppressed. An unknown id shows "This post no longer exists".
- **`components/BlogPostForm.tsx`** — local state per field; `save(draft)` validates (title, summary,
  a non-empty body — `EMPTY_BODY` matches the editor's blank `<p></p>` — and the slug pattern),
  splits tags on commas, and calls `onSave`. Buttons are **Publish / Save draft** for a draft and
  **Save changes / Unpublish** for a published post. Cover upload stores the returned path.
- **`components/UpdateWebsiteDialog.tsx`** — shadcn `AlertDialog`, props `open` / `onClose`.
  **Update now** runs `updateWebsite()` then closes; **Later**, Escape and the overlay just close.
- **`components/RichTextEditor.tsx`** — TipTap (`@tiptap/react`, `starter-kit` with headings limited
  to 2–3, `extension-link` with `openOnClick: false`, `extension-image`). `TOOLS` / `HISTORY_TOOLS`
  are data-driven toolbar buttons; the link tool uses `prompt` (empty removes the link); the image
  button uploads, asks for alt text, then inserts. Content is styled with Tailwind `prose`, matching
  the website.
- **`App.tsx`**, **`Sidebar.tsx`**, **`MainLayout.tsx`** — the three routes, the **Blog** menu item,
  and `pathname.startsWith('/blog')` → active tab `blog`.

### Web
- **`src/lib/blog.ts`** — `loadBlogPosts()`, the collection loader (table above). Maps each API post
  to an entry: `id` = slug, `pubDate` = `published_at`, `updatedDate` only when `updated_at` is more
  than a minute after `published_at` (a first publish writes both within milliseconds), `html` and
  `coverImage` with media paths rewritten to `/blog-media/<file>`. `mirrorImage` skips files already
  on disk. The target is `public/blog-media` under `process.cwd()`, which is `apps/web` for every npm
  script; the loader runs during content sync, before Astro copies `public/` into `dist/`.
- **`src/content.config.ts`** — `blog` collection with `loader: loadBlogPosts` and the entry schema.
- **`src/pages/blog/index.astro`**, **`[...slug].astro`** — unchanged structure; the index card gains
  the cover image and the post page prints `post.data.html` with `set:html`.

## Not covered
- No preview of a draft on the website; the editor's styling is the preview.
- No scheduled publishing, and the publish date cannot be chosen.
- No clean-up of unused S3 images.
