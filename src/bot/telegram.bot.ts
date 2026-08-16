import https from "https";

import { Telegraf } from "telegraf";

import { env } from "../config/env";
import { messages } from "../i18n/es";
import {
  expensesCommand,
  getFeesByMonthCommand,
  handleExpenseMessage,
  helpCommand,
  startCommand,
  topCommand,
  totalByDayCommand,
  totalByMonthCommand,
  totalByMonthToUsdCommand,
  totalByYearCommand,
} from "./commands";

export const createTelegramBot = (): Telegraf => {
  const bot = new Telegraf(env.telegramBotToken, {
    telegram: {
      agent: new https.Agent({
        family: 4,
        keepAlive: true,
        keepAliveMsecs: 10000,
      }),
    },
  });

  bot.use(async (ctx, next) => {
    const userId = ctx.from?.id ?? messages.logs.unknown;
    const username = ctx.from?.username ? `@${ctx.from.username}` : messages.logs.noUsername;
    const chatId = ctx.chat?.id ?? messages.logs.unknown;
    const messageText =
      ctx.message && "text" in ctx.message ? ctx.message.text : messages.logs.nonTextUpdate;

    console.log(messages.logs.telegramUseAttempt(userId, username, chatId, messageText));

    return next();
  });

  bot.use(async (ctx, next) => {
    const userId = ctx.from?.id;

    if (!userId || !env.allowedTelegramUserIds.includes(userId)) {
      await ctx.reply(messages.bot.userNotAllowed);
      return;
    }

    return next();
  });

  bot.start(startCommand);
  bot.help(helpCommand);
  bot.command("expenses", expensesCommand);
  bot.command("top", topCommand);
  bot.command("totalbyday", totalByDayCommand);
  bot.command("totalbymonth", totalByMonthCommand);
  bot.command("totalbymonthtousd", totalByMonthToUsdCommand);
  bot.command("totalbyyear", totalByYearCommand);
  bot.command("getfeesbymonth", getFeesByMonthCommand);
  bot.on("text", handleExpenseMessage);

  bot.catch((error, ctx) => {
    console.error(messages.logs.telegramBotError, error);
    void ctx.reply(messages.bot.unexpectedError);
  });

  return bot;
};
