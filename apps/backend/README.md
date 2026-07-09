# Health Bingo Backend

`@healthbingo/backend` — the Express.js + TypeScript REST API for Health Bingo, using
Sequelize over PostgreSQL. This is a workspace member of the HealthBingo **npm-workspaces +
Turborepo** monorepo; install and run it from the repo root.

## Business Logic

Health Bingo transforms habit-building into a competitive game. Players join challenges with
weekly Bingo cards containing health-related tasks. They earn points for completing tasks and
climb a leaderboard.

### Core Features
- **Challenges**: Organizers create wellness challenges with different tiers (Free, Premium, Pro)
- **Bingo Cards**: Weekly 4x4, 4x5, or 4x6 grids with health tasks
- **Points & Awards**: Earn points and badges for completing Bingo, logging measures, and achievements
- **Categories**: Weight Loss, Mental Well-being, Physical Health, Nutrition
- **Pricing**: Pay-per-challenge model (only organizers pay), via Stripe and Apple In-App Purchase

## Tech Stack

- Node.js (>=22.9.0)
- Express.js + TypeScript
- PostgreSQL + Sequelize (+ sequelize-cli for migrations/seeders)
- JWT authentication, plus Google and Apple sign-in
- Joi request validation (`express-joi-validation`)
- Stripe + Apple IAP payments, Firebase Cloud Messaging, AWS S3 uploads, Nodemailer email
- npm workspaces (part of the Turborepo monorepo)

## Project Structure

```
apps/backend/
├── src/
│   ├── config/            # Centralized environment config (env.ts) + wiring
│   ├── constants/         # Shared backend constants
│   ├── controllers/       # HTTP request handlers
│   ├── database/          # Database layer
│   │   ├── models/        # Sequelize model definitions
│   │   ├── migrations/    # Database migrations
│   │   ├── seeders/       # Database seeders
│   │   └── config.js      # Sequelize CLI DB config (reads DATABASE_URL)
│   ├── jobs/              # Scheduled jobs (node-cron): week advance, expiry, notifications
│   ├── middleware/        # Express middleware (auth, upload, validation, error handling)
│   ├── routes/            # API route definitions
│   ├── schemas/           # Joi validation schemas
│   ├── services/          # Business logic layer
│   ├── types/             # TypeScript type definitions
│   ├── utils/             # Utility functions
│   └── index.ts           # Application entry point
├── scripts/
│   └── copy-assets.js     # Copies non-TS assets into dist/ during build
├── package.json           # Dependencies and scripts
├── tsconfig.json          # TypeScript configuration
├── .sequelizerc           # Sequelize CLI configuration
├── .eslintrc.js           # ESLint configuration
└── .env.example           # Environment variables template
```

> Canonical project documentation lives in the repo-root `docs/` folder (see `docs/modules/backend.md`),
> not inside this app.

## Quick Start

Run these from the **repo root** unless noted.

1. **Install dependencies** (installs all workspace apps)
   ```bash
   npm install
   ```

2. **Setup environment**
   ```bash
   cd apps/backend
   cp .env.example .env
   # Edit .env with your DATABASE_URL, JWT secrets, and integration keys
   ```

3. **Database setup** (from `apps/backend`)
   ```bash
   # Point DATABASE_URL at a PostgreSQL instance, then:
   npm run db:migrate
   npm run db:seed
   ```

4. **Start development** (from repo root, or `apps/backend`)
   ```bash
   npm run dev
   ```

## Scripts

Run from `apps/backend` (or via Turbo from the repo root):

```bash
npm run dev          # Start development server (ts-node-dev, hot reload)
npm run build        # Compile TypeScript and copy assets into dist/
npm run start        # Start production server (node dist/index.js)
npm run check        # Type checking (tsc --noEmit)
npm run lint         # Lint src
npm run lint:fix     # Lint and auto-fix
npm run db:migrate   # Run pending migrations
npm run db:seed      # Run all seeders
npm run db:reset     # Drop, create, migrate, and seed the database
```

## Security

- Helmet for security headers
- CORS configuration
- Rate limiting (`express-rate-limit`)
- JWT authentication
- Input validation with Joi (`express-joi-validation`)
- Password hashing with bcryptjs

## Admin Chat Environment

Configure these environment variables to enable admin chat with OpenAI and MCP Toolbox:

- `OPENAI_API_KEY`: OpenAI API key used for chat completion requests
- `OPENAI_MODEL`: Optional model override (defaults to `gpt-4o-mini`)
- `TOOLBOX_URL`: Base URL for the Toolbox server
- `TOOLBOX_TOOLSET_NAME`: Toolbox toolset name (for example, `database`)

See `.env.example` for the full list of supported environment variables (database, auth, Google/Apple
sign-in, Apple IAP, email, Stripe, Firebase, and AWS S3).
