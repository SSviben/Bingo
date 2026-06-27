# Health Bingo Backend

Express.js backend for a Health Bingo game application built with TypeScript, Sequelize, and PostgreSQL.

## Business Logic

Health Bingo transforms habit-building into a competitive game. Players join challenges with weekly Bingo cards containing health-related tasks. They earn points for completing tasks and can use wild cards for missed items.

### Core Features
- **Challenges**: Organizers create wellness challenges with different tiers (Free, Premium, Pro)
- **Bingo Cards**: Weekly 4x4, 4x5, or 4x6 grids with health tasks
- **Points System**: Earn points for completing Bingo, weight loss, and achievements
- **Categories**: Weight Loss, Mental Well-being, Physical Health, Nutrition
- **Pricing**: Pay-per-challenge model (only organizers pay)

## Tech Stack

- Node.js (>=18.0.0)
- Express.js + TypeScript
- PostgreSQL + Sequelize
- JWT Authentication
- Yarn

## Project Structure

```
├── src/                   # Source code
│   ├── database/          # Database configuration and models
│   │   ├── models/        # Sequelize model definitions
│   │   ├── migrations/    # Database migrations
│   │   ├── seeders/       # Database seeders
│   │   ├── config.js      # Database configuration
│   │   └── index.ts       # Database connection setup
│   ├── controllers/       # HTTP request handlers
│   ├── middleware/        # Express middleware
│   ├── routes/            # API route definitions
│   ├── services/          # Business logic layer
│   ├── interfaces/        # TypeScript type definitions
│   ├── utils/             # Utility functions
│   └── index.ts           # Application entry point
├── docs/                  # Documentation
│   ├── requirements.md    # Business requirements
│   ├── database-schema.md # Database schema documentation
│   ├── development-guide.md # Development setup and guidelines
│   └── env.example        # Environment variables template
├── package.json           # Dependencies and scripts
├── tsconfig.json          # TypeScript configuration
├── .sequelizerc           # Sequelize CLI configuration
├── .eslintrc.js           # ESLint configuration
├── .gitignore             # Git ignore rules
└── yarn.lock              # Dependency lock file
```

## Quick Start

1. **Install dependencies**
   ```bash
   yarn install
   ```

2. **Setup environment**
   ```bash
   cp docs/env.example .env
   # Edit .env with your database and JWT settings
   ```

3. **Database setup**
   ```bash
   # Create PostgreSQL database
   createdb bingo
   createdb bingo_test  # for testing
   
   # Run migrations and seeders
   npx sequelize-cli db:migrate
   npx sequelize-cli db:seed:all
   ```

4. **Start development**
   ```bash
   yarn dev
   ```

## Development

```bash
yarn dev                    # Start development server
yarn build                  # Build for production
yarn start                  # Start production server
yarn check                  # Type checking
yarn lint                   # Linting
npx sequelize-cli db:migrate    # Run migrations
npx sequelize-cli db:seed:all   # Seed database
npx sequelize-cli db:migrate:undo    # Undo last migration
npx sequelize-cli db:migrate:undo:all # Undo all migrations
```

## Security

- Helmet for security headers
- CORS configuration
- Rate limiting
- JWT authentication
- Input validation with express-validator
- Password hashing with bcryptjs

## Admin Chat Environment

Configure these environment variables to enable admin chat with OpenAI and MCP Toolbox:

- `OPENAI_API_KEY`: OpenAI API key used for chat completion requests
- `OPENAI_MODEL`: Optional model override (defaults to `gpt-4o-mini`)
- `TOOLBOX_URL`: Base URL for the Toolbox server
- `TOOLBOX_TOOLSET_NAME`: Toolbox toolset name (for example, `database`)
