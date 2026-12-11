# Data Model

Backend persistence is **PostgreSQL via Sequelize 6**. Models live in
`apps/backend/src/database/models`; associations are wired in `models/index.ts`; schema evolution is
in `apps/backend/src/database/migrations` (sequential `NNN-*.js`, currently through `038-*`). Every
model uses `underscored: true` (snake_case columns) and has `created_at` / `updated_at` timestamps
unless noted. TypeScript shapes are the domain `*Attributes` interfaces in `@healthbingo/domain`
(documented in `docs/modules/packages.md`).

The per-column schemas below were **read directly from the model files** (2026-07-01) — types,
nullability, defaults, foreign keys, and indexes are accurate to the code. All primary keys are
`UUID` (`defaultValue: UUIDV4`).

## Entities
| Model | Table | Purpose |
|---|---|---|
| `User` | `users` | Account: email/password (password nullable for social), social identity, `fcm_token`, `activated`. |
| `ChallengeCategory` | `challenge_categories` | Challenge category catalogue (premium gating, image/color). |
| `Challenge` | `challenges` | A challenge run by an organizer: plan, status, board size, invitation/payment fields. |
| `BingoCard` | `bingo_cards` | Reusable bingo-card template (default/custom). |
| `BingoTask` | `bingo_tasks` | One week's board for a challenge (`card_ids`, `status`). |
| `Participant` | `participants` | A user (or invited email) in a challenge; scoreboard fields. |
| `Progress` | `progress` | A participant's play of one `BingoTask`. |
| `Measure` | `measures` | A logged measurement (e.g. weigh-in). |
| `Message` | `messages` | Challenge chat message. |
| `Payment` | `payments` | Stripe/IAP payment record. |
| `PricingTierGrant` | `pricing_tier_grants` | A pricing tier granted to selected users or all users for a time window. |
| `PricingTierGrantUser` | `pricing_tier_grant_users` | Join table: the selected users of a grant. |
| `BlogPost` | `blog_posts` | A marketing-website blog post written in admin. |
| *(no model)* | `promos` | Legacy promo codes. Nothing reads or writes it. |
| `VerificationCode` | `verification_codes` | Email activation / password-reset codes. |

## Column schemas

### `users`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | no | UUIDV4 | PK |
| `email` | STRING | no | | validated `isEmail` |
| `first_name` | STRING | no | | |
| `last_name` | STRING | no | | |
| `display_name` | STRING | yes | | |
| `country` | STRING | yes | | |
| `timezone` | STRING | yes | | |
| `push_reminders` | BOOLEAN | no | `true` | |
| `auth_provider` | ENUM | no | | `email` / `google` / `apple` / `facebook` |
| `image` | STRING | yes | | S3 key or URL |
| `password` | STRING | yes | | bcrypt-hashed by `beforeCreate`/`beforeUpdate` hooks (cost 12); null for social |
| `role` | ENUM | | `user` | `admin` / `user` |
| `fcm_token` | STRING | yes | | push token |
| `activated` | BOOLEAN | no | `false` | email-verified flag |
| `marketing_consent` | BOOLEAN | no | `false` | Opted in to promotional email. Written by the registration checkbox, by the Profile screen and, to `false` only, by the admin opt-out (`features/user-auth.md` § *Marketing consent*); every row created before migration `038` is `false`. |
| `marketing_consent_at` | DATE | yes | | Server time of the latest change to `marketing_consent`: the opt-in date while it is `true`, the withdrawal date when it is `false`; `NULL` = never opted in. |

`PRIVATE_USER_FIELDS` (`models/User.ts`) — `password`, `fcm_token`, `marketing_consent`,
`marketing_consent_at` — is the list every query that embeds *another* user (organizer, participant,
message sender) excludes. The admin user list (`getUsers`) hides only `password` and `fcm_token`,
because admins need the consent columns.

**Index:** unique `(email, role)` — the same email may exist once per role.

### `challenge_categories`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | no | UUIDV4 | PK |
| `name` | STRING | no | | unique |
| `description` | TEXT | no | | |
| `is_premium` | BOOLEAN | no | `false` | premium-only category |
| `tracks_weight` | BOOLEAN | no | `false` | **capability flag** — the category logs weigh-ins (migration `032`) |
| `image` | STRING | yes | | |
| `color` | STRING | yes | | |

`tracks_weight` is how the backend decides whether a challenge does weigh-ins — weigh-in prompts and
the leaderboard's `is_weight_loss_challenge` flag both read it. It replaced a hardcoded weight-loss
category UUID (2026-08-05), which was **wrong in most environments**: seeder `001` mints category ids
with `randomUUID()` at seed time, so every database has different ones. Migration `032` backfills
`tracks_weight = true WHERE name = 'Weight loss'` — the only place the display name is load-bearing,
and a miss there is visible at deploy time rather than silent at runtime. Adding a second
weight-tracking category is now a data change, not a code change.

### `challenges`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | no | UUIDV4 | PK |
| `organizer_id` | UUID | no | | FK → `users.id` (CASCADE) |
| `title` | STRING | no | | |
| `plan` | ENUM | no | | `free` / `premium` / `pro` |
| `is_organizer_participant` | BOOLEAN | no | `true` | |
| `duration` | INTEGER | no | | weeks |
| `card_size` | INTEGER | no | | 16/20/24 (domain `CardSize`, **stored as int**) |
| `status` | ENUM | no | | `active`/`inactive`/`finish`/`finishing`/`pending`/`unpaid` |
| `image` | STRING | yes | | |
| `category_id` | UUID | no | | FK → `challenge_categories.id` (CASCADE) |
| `invitation_code` | STRING | yes | | **unique** |
| `payment_intent_id` | STRING | yes | | Stripe intent id (`pi_…`) — **must not be UUID**, see migration `031` |
| `promo_code` | STRING | yes | | Legacy: the promo code that activated the challenge. No longer written. |
| `pricing_tier` | STRING | yes | | `standard`/`discounted`/`complimentary` — the tier the challenge was last priced at; final once paid. `NULL` for Free-plan and pre-`035` rows. |
| `starting_day_of_week` | ENUM | no | | `monday`…`sunday` |
| `activated_at` | DATE | yes | | When the challenge left `unpaid` (or was created, for a free or complimentary one). `expireElapsedChallenges` counts the duration from here, falling back to `created_at` for rows older than migration `036`. |
| `idle_weeks` | INTEGER | no | `0` | Start days on which the challenge was not playing; each one extends the end date by a week, up to `duration` weeks in total (migration `037`). |

### `bingo_cards`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | no | UUIDV4 | PK |
| `name` | STRING | no | | |
| `color` | STRING | no | | |
| `type` | ENUM | no | | `default` / `custom` |
| `category_ids` | ARRAY(STRING) | no | `[]` | denormalized category ids (see quirk below) |
| `created_by` | UUID | no | | FK → `users.id` (CASCADE) |
| `font_color` | STRING | no | | |
| `font_name` | STRING | no | | |

### `bingo_tasks`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | no | UUIDV4 | PK |
| `card_ids` | ARRAY(UUID) | no | `[]` | ordered/shuffled board cells (length = `card_size`) |
| `week_number` | INTEGER | no | | |
| `challenge_id` | UUID | no | | FK → `challenges.id` (CASCADE) |
| `status` | ENUM | no | `not_ready` | `finished`/`in_progress`/`ready`/`not_ready` |

### `participants`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | no | UUIDV4 | PK |
| `user_id` | UUID | yes | | FK → `users.id` (CASCADE); **null when invited by email pre-signup** |
| `email` | STRING | no | | |
| `challenge_id` | UUID | no | | FK → `challenges.id` (CASCADE) |
| `joined_at` | DATE | yes | | |
| `is_organizer` | BOOLEAN | no | `false` | |
| `status` | ENUM | no | | `joined`/`left`/`rejected`/`pending`/`banned`/`finished` |
| `locked` | BOOLEAN | no | `false` | |
| `points` | INTEGER | no | `0` | cumulative score (maintained by `pointCalculator`) |
| `wild_cards` | INTEGER | no | `0` | |

**Index:** unique `(email, challenge_id)`.

### `progress`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | no | UUIDV4 | PK |
| `user_id` | UUID | no | | FK → `users.id` (CASCADE) |
| `bingo_task_id` | UUID | no | | FK → `bingo_tasks.id` (CASCADE) |
| `current_progress` | ARRAY(STRING) | no | `[]` | index-parallel to `bingo_tasks.card_ids`; `'unmark'`/`'mark'`/ISO-timestamp |
| `completion_date` | DATE | yes | | set when all cells checked |
| `points_earned` | INTEGER | no | `0` | that week's points |
| `awards` | ARRAY(STRING) | yes | `[]` | `AwardType[]` |

**Index:** unique `(user_id, bingo_task_id)`.

### `measures`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | no | UUIDV4 | PK |
| `user_id` | UUID | no | | FK → `users.id` (CASCADE) |
| `challenge_id` | UUID | no | | FK → `challenges.id` (CASCADE) |
| `week_number` | INTEGER | no | | |
| `type` | STRING | no | | e.g. `weight` |
| `value` | FLOAT | no | | |

**Indexes:** unique `(user_id, challenge_id, week_number, type)` (`measures_user_challenge_week_type_unique`); plus `(user_id)`, `(challenge_id)`, `(week_number)`. **No `loss` column** — domain `MeasureAttributes.loss?` is a **computed/response** field, not stored.

### `messages`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | no | UUIDV4 | PK |
| `content` | TEXT | no | | |
| `image_url` | STRING | yes | | S3 key |
| `sent_by` | UUID | yes | | FK → `users.id`; **null for System messages** |
| `challenge_id` | UUID | yes | | FK → `challenges.id` |
| `sent_time` | DATE | no | `NOW` | |

**Indexes:** `(sent_by)`, `(sent_time)`, `(challenge_id)`. (Message FKs declare no explicit CASCADE.)

### `payments`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | no | UUIDV4 | PK |
| `stripe_payment_id` | STRING | yes | | Stripe object id (`ch_…`/`pi_…`) or Apple `transaction_id`; unique only **with** `type` |
| `user_id` | UUID | yes | | FK → `users.id` (**SET NULL**, migration `036`) — a payment outlives its user so past revenue does not change when an account is deleted |
| `challenge_id` | UUID | yes | | FK → `challenges.id` (**SET NULL**, migration `036`; added by `034`). The **attribution** link used by the payments report and by the Apple replay check. Nullable because pre-`034` Apple rows have no way to recover it |
| `amount` | INTEGER | no | | **cents** |
| `currency` | STRING | no | | |
| `status` | STRING | no | | |
| `payment_intent` | STRING | yes | | Stripe intent id; **Apple rows never set it** — that is why attribution moved to `challenge_id` |
| `object` | STRING | no | | Stripe object type |
| `metadata` | JSON | yes | | |
| `type` | STRING | yes | | Stripe event type, or `apple_iap.purchase`/`.upgrade` |
| `created_at` / `updated_at` | DATE | no | `NOW` | explicitly defined (not just auto-timestamps) |

**Indexes:** `(user_id)`, `(stripe_payment_id)`, `(status)`, `(challenge_id)`.
**Constraints:** `payments_stripe_payment_id_type_unique` on `(stripe_payment_id, type)` — migration
`033`. One row per Stripe object **per event type**: `charge.succeeded`, `charge.updated` and
`charge.failed` all carry the same Charge, so the id alone is legitimately repeated and must not be
constrained on its own. Nulls are unconstrained (Postgres allows repeated nulls), which is fine — a
row without a `stripe_payment_id` is not a payment record worth deduplicating. See
`docs/features/challenge-payments.md`.

### `pricing_tier_grants`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | no | UUIDV4 | PK |
| `applies_to_all` | BOOLEAN | no | `false` | `true` = every user; the join table is then empty and ignored |
| `tier` | ENUM | no | | `discounted`/`complimentary` (`standard` is the absence of a grant) |
| `starts_at` | DATE | no | | UTC |
| `ends_at` | DATE | yes | | UTC; `NULL` = no end |
| `note` | STRING | yes | | on a `discounted` grant, shown to its users as the promo label above the price; internal on a `complimentary` grant |
| `created_by` | UUID | yes | | FK → `users.id` (SET NULL) |

**Indexes:** `(starts_at, ends_at)`. `belongsToMany(User, as: 'users')` through the table below.

### `pricing_tier_grant_users`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `grant_id` | UUID | no | | PK part; FK → `pricing_tier_grants.id` (CASCADE) |
| `user_id` | UUID | no | | PK part; FK → `users.id` (CASCADE); indexed |

No timestamps. See `docs/features/pricing-tiers.md` for why this is a join table.

### `blog_posts`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | no | UUIDV4 | PK |
| `title` | STRING | no | | |
| `slug` | STRING | no | | **unique**; the post's URL is `/blog/<slug>` on the website |
| `description` | TEXT | no | | summary for the blog card, meta description and social previews |
| `body` | TEXT | no | | sanitised HTML; image `src` values are host-less `/api/blog/media/<file>` paths |
| `tags` | ARRAY(STRING) | no | `[]` | |
| `cover_image` | STRING | yes | | host-less `/api/blog/media/<file>` path |
| `author` | STRING | no | `Health Bingo` | |
| `draft` | BOOLEAN | no | `true` | `false` = published |
| `published_at` | DATE | yes | | set on first publish, then never changed |

**Indexes:** unique `slug`; `(draft, published_at)`. No associations. See `docs/features/blog.md`.

### `promos` (legacy — no model)
The record of promo codes that were issued; nothing reads or writes it.
Columns: `id`, `code` (unique), `expiration_date`, `usage_limit`, `deleted`, timestamps (migration `021`).

### `apple_tokens`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `user_id` | UUID | no | | PK; FK → `users.id` (CASCADE) |
| `refresh_token` | TEXT | no | | Apple refresh token, used only to revoke access on account deletion |
| `client_id` | STRING | no | | The Apple client it was issued to (bundle id or Services ID) |

Kept out of `users` so it can never ride along in a user payload. Model `AppleToken`.

### `job_runs` (no model)
`job_name` + `run_date` (composite PK), `created_at`. One row per Sydney day claims the nightly run
— see `docs/modules/backend.md`.

### `verification_codes`
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | no | UUIDV4 | PK |
| `user_id` | UUID | yes | | FK → `users.id` (CASCADE) |
| `email` | STRING | no | | validated `isEmail` |
| `code` | STRING | no | | 6-digit (`verificationCode.service`) |
| `type` | ENUM | no | | `password_reset` / `account_activation` |
| `expires_at` | DATE | no | | 15-minute TTL |
| `used` | BOOLEAN | no | `false` | |

**Indexes:** `(user_id)`, `(email)`, `(code)`, `(type)`.

### `BingoCardChallengeCategory` (join table)
Through-table for the `BingoCard` ↔ `ChallengeCategory` many-to-many: `bingo_card_id`,
`challenge_category_id`.

## Relationships (verified against `models/index.ts`)

```
User 1───* Challenge        (organizer_id, as: organizedChallenges)
User 1───* Participant      (user_id, as: participants)
User 1───* BingoCard        (created_by, as: createdBingoCards)
User 1───* Payment          (user_id, as: payments)
User 1───* Message          (sent_by, as: messages)
User 1───* Measure          (user_id, as: measures)
User 1───* Progress         (user_id, as: progress)
User 1───* VerificationCode (user_id, as: verificationCodes)

ChallengeCategory 1───* Challenge   (category_id, as: challenges)

Challenge *───1 User                (organizer_id, as: organizer)
Challenge *───1 ChallengeCategory   (category_id, as: category)
Challenge 1───* Participant         (challenge_id, as: participants)
Challenge 1───* BingoTask           (challenge_id, as: bingoTasks)
Challenge 1───* Message             (challenge_id, as: messages)

BingoTask *───1 Challenge           (challenge_id, as: challenge)
BingoTask 1───* Progress            (bingo_task_id, as: progress)

Participant *───1 User              (user_id, as: user)
Participant *───1 Challenge         (challenge_id, as: challenge)

BingoCard *───1 User                (created_by, as: creator)
BingoCard *───* ChallengeCategory   (through BingoCardChallengeCategory)

Progress *───1 User                 (user_id, as: user)
Progress *───1 BingoTask            (bingo_task_id, as: bingoTask)

Payment  *───1 User                 (user_id, as: user)
Payment  *───1 Challenge            (challenge_id — column + FK only, no association alias)
Message  *───1 User                 (sent_by, as: sender)
Message  *───1 Challenge            (challenge_id, as: challenge)
Measure  *───1 User                 (user_id, as: user)
Measure  *───1 Challenge            (challenge_id, as: challenge)
VerificationCode *───1 User         (user_id, as: user)
```

## Conventions
- Foreign keys are snake_case (`organizer_id`, `category_id`, `bingo_task_id`, `sent_by`, …); most use
  `onUpdate/onDelete: CASCADE` (Message FKs are the exception — no explicit cascade).
- Passwords are bcrypt-hashed (cost 12) by `User` model hooks; `password` is nullable (social sign-in).
- Money (`payments.amount`, plan prices in `PaymentPlans`) is in **integer cents**.

## Notable modeling quirks
- **`challenges.card_size` is stored as `INTEGER`** though the domain types it as the `CardSize` enum.
- **`BingoCard` carries both** a denormalized `category_ids` ARRAY column **and** the
  `BingoCardChallengeCategory` M2M join table — the array is what the app reads/writes in practice.
- **`measures` has no `loss` column** — weight loss is computed at read time (leaderboard / scoring).
- **`messages.sent_by` is nullable** — System messages (bingo completion, weigh-in prompt) have no user.
- **`participants.user_id` is nullable** — invitees exist by email before they sign up.

## Migrations
Schema evolution is 40 sequential files in `apps/backend/src/database/migrations` (`001-*`…`040-*`).
Historical highlights (from migration filenames — read the bodies before relying on specifics):
`013` made `User.password` nullable (social accounts); `019` moved bingo-card ids to UUID; `020`/`022`
reworked challenge status/payment fields; `023`/`024`/`025` added `fcm_token` / `activated` /
verification codes; `026` added category `color`/`icon`; `030` added the `finishing` status; `031`
fixed the `payment_intent_id` type; `032` added category `tracks_weight` (which retired the hardcoded
weight-loss category id); `033` added the unique `(stripe_payment_id, type)` payment-event
constraint that makes `createPayment` idempotent; `034` added `payments.challenge_id` and backfilled it
from `payment_intent` (Stripe rows only — Apple rows predating it stay null); `035` created
`pricing_tier_grants` + `pricing_tier_grant_users` and added `challenges.pricing_tier`; `036` added
`challenges.activated_at`, made `payments.user_id` nullable and switched both `payments` foreign keys
from `CASCADE` to `SET NULL`; `037` created `apple_tokens` and `job_runs` and added `challenges.idle_weeks`;
`038` added `users.marketing_consent` + `users.marketing_consent_at`; `039` created `blog_posts`; `040`
is a **data** migration inserting the three original blog posts from `database/seed-data/blogPosts.json`.
For exact column types/defaults the model files above are authoritative; run `npm run db:migrate` from
`apps/backend`.
