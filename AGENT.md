# Expense Bot Agent Guide

This repository is a small TypeScript Telegram bot for recording expense messages into MongoDB. It also exposes a minimal Express health endpoint.

## Project Shape

- Runtime stack: Node.js, TypeScript, CommonJS, Express, Telegraf, MongoDB, Mongoose, dotenv.
- Main entry point: `src/server.ts`.
- Express app factory: `src/app.ts`.
- Telegram bot factory: `src/bot/telegram.bot.ts`.
- Bot command handlers: `src/bot/commands.ts`.
- Mongo connection helpers: `src/db/mongo.ts`.
- Environment parsing and validation: `src/config/env.ts`.
- Spanish user-facing messages and log text: `src/i18n/es.ts`.
- Expense domain code: `src/expenses/*`.
- Maintenance scripts: `src/scripts/*`.

Compiled JavaScript is emitted to `dist/`. Source code lives under `src/`.

## Commands

- Install dependencies: `npm install`
- Development server: `npm run dev`
- TypeScript build: `npm run build`
- Run compiled app: `npm start`
- Docker rebuild app image: `npm run docker:rebuild`
- Backup MongoDB: `npm run backup:mongo`
- Suggest category keywords: `npm run suggest:expense-categories`
- Recategorize expenses: `npm run recategorize:expenses`
- Sanitize missing categories: `npm run sanitize:expense-categories`

There is currently no test script. Use `npm run build` as the baseline verification after code changes.

## Runtime Behavior

`src/server.ts` validates env, connects MongoDB, creates the Express app, creates the Telegram bot, starts the HTTP server, then launches Telegraf polling. It handles `SIGINT` and `SIGTERM` by stopping the bot, closing the HTTP server, disconnecting MongoDB, and exiting.

The Express app only has:

- `GET /health` -> `{ "status": "ok" }`

The Telegram bot:

- Logs every use attempt with user id, username, chat id, and message text.
- Requires `ctx.from.id` to be included in `TELEGRAM_ALLOWED_USER_IDS`.
- Replies with `messages.bot.userNotAllowed` when the user is not authorized.
- Registers `/start`, `/help`, `/expenses`, `/top`, `/totalbyday`, `/totalbymonth`, `/totalbyyear`, and `/getfeesbymonth`.
- Treats plain text messages as expense entries unless the chat/user is waiting for a dollar-rate reply after `/getfeesbymonth`.

## Environment

Use `.env.example` as the template:

- `NODE_ENV`
- `PORT`
- `MONGO_URI`
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_ALLOWED_USER_IDS`

`TELEGRAM_ALLOWED_USER_IDS` is a comma-separated list of positive integer Telegram user ids. Empty or unset means no one is allowed to use the bot.

`validateEnv()` only requires `TELEGRAM_BOT_TOKEN`; parsing also rejects invalid `PORT` and invalid allowed user ids.

Do not commit real bot tokens, private user ids, or production connection strings. If you see secrets in tracked or modified files, flag that explicitly instead of spreading them into docs, examples, logs, or new code.

## Expense Parsing

`parseExpense()` in `src/expenses/expense.parser.ts` finds the first amount-like token in a message and treats the remaining text as the description.

Supported amount/currency forms include:

- `coffee 1200`
- `$2500 groceries`
- `taxi 8.50 USD`
- `8,50 EUR`
- `refund -1200`

Currency defaults:

- `$` -> `ARS`
- `€` -> `EUR`
- `£` -> `GBP`
- Explicit `ARS`, `USD`, `EUR`, or `GBP` wins.
- Otherwise defaults to `ARS`.

If the description is empty after removing the amount, it uses `messages.expenses.defaultDescription`.

## Expense Model

The Mongoose model is `ExpenseModel` in `src/expenses/expense.model.ts`.

Fields:

- `userId: number`
- `chatId: number`
- `amount: number`
- `description: string`
- `category: ExpenseCategory`
- `currency: string`
- `rawText: string`
- timestamps: `createdAt`, `updatedAt`

Indexes exist on `userId`, `chatId`, and `category`.

Service functions in `src/expenses/expense.service.ts` are chat-scoped. Aggregations group totals by both category and currency.

## Categories

Categories are defined in two places and must stay in sync:

- `ExpenseCategory` union in `src/expenses/expense.types.ts`
- `expenseCategories` array in `src/expenses/expense.category.ts`

Spanish display labels live in `messages.expenses.categories` in `src/i18n/es.ts`.

When adding or renaming a category, update all three places. Also update keyword rules in `categoryKeywords`, and consider running:

- `npm run suggest:expense-categories`
- `npm run recategorize:expenses -- --dry-run`
- `npm run recategorize:expenses`

The category matcher normalizes accents and lowercases descriptions, then checks whether the normalized description includes any keyword. Category order matters because the first keyword match wins.

## Bot Output Conventions

The bot is Spanish-first. Keep user-facing Telegram replies in `src/i18n/es.ts`, not inline in handlers.

Money formatting uses `Intl.NumberFormat("es-AR")` with two decimal places and prefixes the currency code, for example `ARS 1.200,00`.

Date and period titles also use Argentine Spanish formatting. Current day, month, and year commands use the server's local timezone through JavaScript `Date`.

## Operational Scripts

All scripts compile first through package scripts, then run from `dist/scripts`.

`backup-mongo.ts`:

- Uses `BACKUP_MONGO_URI` or defaults to `mongodb://localhost:27017/expense-bot`.
- Writes timestamped JSON backups into the workspace-root `backups/` directory by default. Set `BACKUP_DIR` to override this location.
- Dumps every collection in the selected database.

`suggest-expense-categories.ts`:

- Reads expenses and suggests keyword additions or new category candidates.
- Options use `--name=value` style.
- Supports `--chat-id`, `--from`, `--to`, `--limit`, `--min-count`, and `--min-length`.

`recategorize-expenses.ts`:

- Recomputes categories from descriptions.
- Defaults to `fromCategory=other`.
- Supports `--all`, `--dry-run`, `--chat-id`, and `--from-category`.
- Only updates the `category` field.

`sanitize-expense-categories.ts`:

- Finds expenses with missing, null, or empty category.
- Sets category based on current keyword rules.

## Docker

`Dockerfile` uses Node 20 Alpine, builds with `npm ci` and `npm run build`, then installs production dependencies and runs `node dist/server.js`.

The workspace-root `docker-compose.yml` defines:

- `app`, exposing port `3000`
- `mongo`, using image `mongo:7` with `mongo-data` volume

Compose reads Telegram credentials and allowed user ids from the workspace-root `.env` file. Do not commit that file.

## Development Notes

- Keep TypeScript strict-compatible.
- Prefer existing simple functions and domain modules over adding broad abstractions.
- Keep database operations chat-scoped unless the task explicitly needs cross-chat behavior.
- Preserve graceful shutdown behavior when changing startup code.
- Do not edit generated `dist/` files.
- Treat `backups/` files as potentially sensitive data. Do not inspect or modify them unless the task explicitly requires it.
- The repo may have a dirty worktree; avoid reverting unrelated user changes.
