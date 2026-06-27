# Data Model

Backend persistence is **PostgreSQL via Sequelize 6**. Models live in
`apps/backend/src/database/models`; associations are wired in `models/index.ts`; schema evolution
is in `apps/backend/src/database/migrations` (sequential `NNN-*.js`, currently through `030-*`).
TypeScript shapes mirror these in `apps/backend/src/interfaces/*.ts`.

> Field-level constraints below are derived from model/association files and migration names. Exact
> column types, nullability, and defaults should be confirmed against the model files and migrations
> before relying on them — marked `[verify]` where not yet read in full.

## Entities

| Model | Purpose |
|---|---|
| `User` | Account: email/password (password nullable for social sign-in), social identities, `fcm_token`, `activated` flag. |
| `ChallengeCategory` | Categorizes challenges; has `color`/`icon` (migration 026). |
| `Challenge` | A health challenge run by an organizer; has status, invitation code, payment fields, `starting_day_of_week`. |
| `BingoCard` | A reusable bingo card template (UUID id per migration 019); has `font_color`/`font_name`. |
| `BingoTask` | A task/cell within a challenge's bingo board; has `status`. |
| `Participant` | Join of `User` ↔ `Challenge`. |
| `Progress` | A user's progress on a `BingoTask`; has awards (migration 018). |
| `Measure` | A user measurement (e.g. weigh-in) tied to user + challenge. |
| `Message` | Chat message in a challenge (sender, optional `image_url`). |
| `Payment` | Stripe payment record tied to a user; has `type`. |
| `Promo` | Promo/discount code. |
| `VerificationCode` | Email/account verification codes per user. |

## Relationships (from `models/index.ts`)

```
User 1───* Challenge        (organizer_id, as: organizedChallenges)
User 1───* Participant      (user_id)
User 1───* BingoCard        (created_by, as: createdBingoCards)
User 1───* Payment          (user_id)
User 1───* Message          (sent_by)
User 1───* Measure          (user_id)
User 1───* Progress         (user_id)
User 1───* VerificationCode (user_id)

ChallengeCategory 1───* Challenge   (category_id)

Challenge *───1 User                (organizer_id, as: organizer)
Challenge *───1 ChallengeCategory   (category_id, as: category)
Challenge 1───* Participant         (challenge_id)
Challenge 1───* BingoTask           (challenge_id)
Challenge 1───* Message             (challenge_id)

BingoTask *───1 Challenge           (challenge_id)
BingoTask 1───* Progress            (bingo_task_id)

Participant *───1 User              (user_id)
Participant *───1 Challenge         (challenge_id)

BingoCard *───1 User                (created_by, as: creator)
BingoCard *───* ChallengeCategory   (through: BingoCardChallengeCategory)

Progress *───1 User                 (user_id)
Progress *───1 BingoTask            (bingo_task_id)

Payment  *───1 User                 (user_id)
Message  *───1 User                 (sent_by, as: sender)
Message  *───1 Challenge            (challenge_id)
Measure  *───1 User                 (user_id)
Measure  *───1 Challenge            (challenge_id)
VerificationCode *───1 User         (user_id)
```

## Conventions

- **Foreign keys are snake_case** (`organizer_id`, `category_id`, `bingo_task_id`, `sent_by`, …).
- **`BingoCard` ↔ `ChallengeCategory` is many-to-many** through the join table
  `BingoCardChallengeCategory`.
- **`BingoCard.id` is a UUID** (converted in migration 019); most other ids are `[verify]` integer
  auto-increment.
- **Challenge status** is an enum extended over time — includes at least `unpaid` (020) and a
  `finishing` state (030). `[verify]` full enum set in `Challenge.ts`.

## Migrations of note
- `013` made `User.password` nullable (enables social-only accounts).
- `019` switched bingo card ids to UUID.
- `022` reworked challenge payment fields.
- `023` added `fcm_token` to users; `024` added `activated`; `025` added verification codes.

[UNKNOWN — needs verification] Per-column types, indexes, and seed data — read the individual model
files and migration bodies before making schema changes.
