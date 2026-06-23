import dotenv from "dotenv";

import { messages } from "../i18n/es";

dotenv.config();

interface EnvConfig {
  nodeEnv: string;
  port: number;
  mongoUri: string;
  telegramBotToken: string;
  allowedTelegramUserIds: number[];
}

const parsePort = (value: string | undefined): number => {
  const port = Number(value ?? 3000);

  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(messages.errors.invalidPort);
  }

  return port;
};

const parseAllowedTelegramUserIds = (value: string | undefined): number[] => {
  if (!value?.trim()) {
    return [];
  }

  const userIds = value
    .split(",")
    .map((userId) => userId.trim())
    .filter(Boolean)
    .map((userId) => Number(userId));

  if (userIds.some((userId) => !Number.isInteger(userId) || userId <= 0)) {
    throw new Error(messages.errors.invalidAllowedUserIds);
  }

  return userIds;
};

export const env: EnvConfig = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: parsePort(process.env.PORT),
  mongoUri: process.env.MONGO_URI ?? "mongodb://mongo:27017/expense-bot",
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN ?? "",
  allowedTelegramUserIds: parseAllowedTelegramUserIds(process.env.TELEGRAM_ALLOWED_USER_IDS),
};

export const validateEnv = (): void => {
  if (!env.telegramBotToken) {
    throw new Error(messages.errors.missingTelegramBotToken);
  }
};
