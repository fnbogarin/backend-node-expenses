import { createApp } from "./app";
import { createTelegramBot } from "./bot/telegram.bot";
import { env, validateEnv } from "./config/env";
import { connectMongo, disconnectMongo } from "./db/mongo";
import { messages } from "./i18n/es";

const startServer = async (): Promise<void> => {
  validateEnv();
  await connectMongo();

  const app = createApp();
  const bot = createTelegramBot();

  const server = app.listen(env.port, () => {
    console.log(messages.logs.serverListening(env.port));
  });

  await bot.launch();
  console.log(messages.logs.telegramBotStarted);

  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    console.log(messages.logs.shutdown(signal));
    bot.stop(signal);
    server.close(async () => {
      await disconnectMongo();
      process.exit(0);
    });
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
};

startServer().catch((error) => {
  console.error(messages.logs.startupFailed, error);
  process.exit(1);
});
