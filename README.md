# Expense Bot

Telegram bot for saving simple expense messages into MongoDB.

## Stack

- Node.js
- TypeScript
- Express
- Telegraf
- MongoDB
- Mongoose
- Docker
- Docker Compose
- dotenv
- ts-node-dev

## Commands

- `/start` - welcome message
- `/help` - examples and command list
- `/expenses` - show recent expenses for the chat
- `/top` - show the top 10 expenses by cost for the chat
- `/totalbyday` - show today's totals by category
- `/totalbymonth` - show this month's totals by category
- `/totalbyyear` - show this year's totals by category

You can save an expense by sending a message with an amount and a description:

```text
coffee 1200
$2500 groceries
taxi 8.50 USD
refund -1200
```

Expenses are automatically categorized from their description with simple keyword rules.

## Environment

Create a `.env` file based on `.env.example`:

```env
NODE_ENV=development
PORT=3000
MONGO_URI=mongodb://mongo:27017/expense-bot
TELEGRAM_BOT_TOKEN=replace-me
TELEGRAM_ALLOWED_USER_IDS=
```

Set `TELEGRAM_ALLOWED_USER_IDS` to a comma-separated list of Telegram user IDs allowed to use the bot. Empty or unset means nobody is allowed.

For local development without Docker, use a MongoDB URI reachable from your machine, for example:

```env
MONGO_URI=mongodb://localhost:27017/expense-bot
```

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm start
```

Compiled files are emitted to `dist/`.

## Docker

```bash
cd ..
cp .env.example .env
docker compose up --build
```

The Compose configuration belongs to the workspace root because it runs the backend, frontend, and MongoDB together. Fill in the workspace-root `.env` before starting it.

## Backups

Run the backup command from this project:

```bash
npm run backup:mongo
```

By default, exports are written to the workspace-root `backups/` directory. Set `BACKUP_DIR` to use a different location. To restore an export, pass its root-relative path:

```bash
npm run restore:mongo -- ../backups/expense-bot-yyyy-mm-dd.json
```

The app exposes an Express health endpoint at:

```text
GET /health
```
