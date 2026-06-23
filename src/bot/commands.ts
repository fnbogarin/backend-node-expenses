import type { Context } from "telegraf";

import type { Expense, ExpenseCategoryTotal } from "../expenses/expense.types";
import { categorizeExpense, expenseCategories } from "../expenses/expense.category";
import { messages } from "../i18n/es";
import {
  createExpense,
  getCategoryTotalsForDay,
  getCategoryTotalsForMonth,
  getCategoryTotalsForYear,
  getCurrencyTotalsForMonth,
  getFeesByMonth,
  listRecentExpenses,
  listTopExpenses,
} from "../expenses/expense.service";
import { parseExpense } from "../expenses/expense.parser";

export type BotCommandContext = Context;

const currencyFormatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const formatMoney = (amount: number, currency = "ARS"): string => {
  return `${currency} ${currencyFormatter.format(amount)}`;
};

const parsePositiveNumber = (text: string): number | null => {
  const value = text.trim().replace(/\s+/g, "");

  if (!value) {
    return null;
  }

  const lastCommaIndex = value.lastIndexOf(",");
  const lastDotIndex = value.lastIndexOf(".");
  const hasComma = lastCommaIndex !== -1;
  const hasDot = lastDotIndex !== -1;
  let normalizedValue = value;

  if (hasComma && hasDot) {
    const decimalSeparator = lastCommaIndex > lastDotIndex ? "," : ".";
    const thousandsSeparator = decimalSeparator === "," ? "." : ",";
    normalizedValue = value.split(thousandsSeparator).join("").replace(decimalSeparator, ".");
  } else if (hasComma) {
    const [, fraction = ""] = value.split(",");
    normalizedValue = fraction.length === 3 ? value.replace(/,/g, "") : value.replace(",", ".");
  } else if (hasDot) {
    const [, fraction = ""] = value.split(".");
    normalizedValue = fraction.length === 3 ? value.replace(/\./g, "") : value;
  }

  const number = Number(normalizedValue);

  return Number.isFinite(number) && number > 0 ? number : null;
};

const categoryLabels: Record<string, string> = messages.expenses.categories;

const formatCategoryLabel = (category: string): string => {
  return categoryLabels[category] ?? category;
};

const formatCategory = (expense: Expense): string => {
  const category = expense.category ?? categorizeExpense(expense.description);
  return formatCategoryLabel(category);
};

const formatCategoryName = (category: ExpenseCategoryTotal["category"]): string => {
  return formatCategoryLabel(category);
};

const formatExpenseLine = (expense: Expense): string => {
  const date = expense.createdAt.toLocaleDateString("es-AR");
  return `${date} - ${expense.description} (${formatCategory(expense)}): ${formatMoney(
    expense.amount,
    expense.currency,
  )}`;
};

const replyWithExpenses = async (
  ctx: BotCommandContext,
  expenses: Expense[],
  emptyMessage: string,
): Promise<void> => {
  if (expenses.length === 0) {
    await ctx.reply(emptyMessage);
    return;
  }

  await ctx.reply(expenses.map(formatExpenseLine).join("\n"));
};

const categoryOrder = new Map(expenseCategories.map((category, index) => [category, index]));

const formatTotalLines = (totals: ExpenseCategoryTotal[]): string[] => {
  const totalsByCurrency = totals.reduce((accumulator, item) => {
    accumulator.set(item.currency, (accumulator.get(item.currency) ?? 0) + item.total);
    return accumulator;
  }, new Map<string, number>());

  return [...totalsByCurrency.entries()]
    .sort(([leftCurrency], [rightCurrency]) => leftCurrency.localeCompare(rightCurrency))
    .map(([currency, total]) => `Total: ${formatMoney(total, currency)}`);
};

const formatCategoryTotalLines = (totals: ExpenseCategoryTotal[]): string[] => {
  return [...totals]
    .sort((left, right) => {
      const categoryDiff = (categoryOrder.get(left.category) ?? 999) - (categoryOrder.get(right.category) ?? 999);

      if (categoryDiff !== 0) {
        return categoryDiff;
      }

      return left.currency.localeCompare(right.currency);
    })
    .map((total) => `${formatCategoryName(total.category)}: ${formatMoney(total.total, total.currency)}`);
};

const replyWithCategoryTotals = async (
  ctx: BotCommandContext,
  title: string,
  totals: ExpenseCategoryTotal[],
): Promise<void> => {
  if (totals.length === 0) {
    await ctx.reply(messages.bot.noExpensesInRange);
    return;
  }

  await ctx.reply([title, ...formatTotalLines(totals), ...formatCategoryTotalLines(totals)].join("\n"));
};

const getMonthTitle = (date: Date): string => {
  const monthName = new Intl.DateTimeFormat("es-AR", { month: "long" }).format(date);
  const capitalizedMonthName = monthName.charAt(0).toUpperCase() + monthName.slice(1);

  return `${capitalizedMonthName} || ${date.getFullYear()}`;
};

const getDayTitle = (date: Date): string => {
  return date.toLocaleDateString("es-AR");
};

const getYearTitle = (date: Date): string => {
  return `${date.getFullYear()}`;
};

type PendingDollarRateRequest = "feesByMonth" | "totalByMonthToUsd";

const pendingDollarRateRequests = new Map<string, PendingDollarRateRequest>();

const getPendingRequestKey = (chatId: number, userId: number): string => {
  return `${chatId}:${userId}`;
};

export const startCommand = async (ctx: BotCommandContext): Promise<void> => {
  await ctx.reply(messages.bot.start);
};

export const helpCommand = async (ctx: BotCommandContext): Promise<void> => {
  await ctx.reply(messages.bot.help);
};

export const expensesCommand = async (ctx: BotCommandContext): Promise<void> => {
  const chatId = ctx.chat?.id;

  if (!chatId) {
    await ctx.reply(messages.bot.chatNotFound);
    return;
  }

  const expenses = await listRecentExpenses(chatId);

  await replyWithExpenses(ctx, expenses, messages.bot.noExpensesYet);
};

export const topCommand = async (ctx: BotCommandContext): Promise<void> => {
  const chatId = ctx.chat?.id;

  if (!chatId) {
    await ctx.reply(messages.bot.chatNotFound);
    return;
  }

  const expenses = await listTopExpenses(chatId);

  await replyWithExpenses(ctx, expenses, messages.bot.noExpensesYet);
};

export const totalByDayCommand = async (ctx: BotCommandContext): Promise<void> => {
  const chatId = ctx.chat?.id;

  if (!chatId) {
    await ctx.reply(messages.bot.chatNotFound);
    return;
  }

  const date = new Date();
  const totals = await getCategoryTotalsForDay(chatId, date);

  await replyWithCategoryTotals(ctx, getDayTitle(date), totals);
};

export const totalByMonthCommand = async (ctx: BotCommandContext): Promise<void> => {
  const chatId = ctx.chat?.id;

  if (!chatId) {
    await ctx.reply(messages.bot.chatNotFound);
    return;
  }

  const date = new Date();
  const totals = await getCategoryTotalsForMonth(chatId, date);

  await replyWithCategoryTotals(ctx, getMonthTitle(date), totals);
};

export const totalByMonthToUsdCommand = async (ctx: BotCommandContext): Promise<void> => {
  const chatId = ctx.chat?.id;
  const userId = ctx.from?.id;

  if (!chatId || !userId) {
    await ctx.reply(messages.bot.chatOrUserNotFound);
    return;
  }

  pendingDollarRateRequests.set(getPendingRequestKey(chatId, userId), "totalByMonthToUsd");
  await ctx.reply(messages.bot.askDollarRate);
};

export const totalByYearCommand = async (ctx: BotCommandContext): Promise<void> => {
  const chatId = ctx.chat?.id;

  if (!chatId) {
    await ctx.reply(messages.bot.chatNotFound);
    return;
  }

  const date = new Date();
  const totals = await getCategoryTotalsForYear(chatId, date);

  await replyWithCategoryTotals(ctx, getYearTitle(date), totals);
};

export const getFeesByMonthCommand = async (ctx: BotCommandContext): Promise<void> => {
  const chatId = ctx.chat?.id;
  const userId = ctx.from?.id;

  if (!chatId || !userId) {
    await ctx.reply(messages.bot.chatOrUserNotFound);
    return;
  }

  pendingDollarRateRequests.set(getPendingRequestKey(chatId, userId), "feesByMonth");
  await ctx.reply(messages.bot.askDollarRate);
};

export const handleExpenseMessage = async (ctx: BotCommandContext): Promise<void> => {
  if (!ctx.message || !("text" in ctx.message)) {
    return;
  }

  const chatId = ctx.chat?.id;
  const userId = ctx.from?.id;
  const rawText = ctx.message.text;

  if (!chatId || !userId) {
    await ctx.reply(messages.bot.chatOrUserNotFound);
    return;
  }

  const pendingRequestKey = getPendingRequestKey(chatId, userId);

  const pendingDollarRateRequest = pendingDollarRateRequests.get(pendingRequestKey);

  if (pendingDollarRateRequest) {
    const dollarRate = parsePositiveNumber(rawText);

    if (!dollarRate) {
      await ctx.reply(messages.bot.invalidDollarRate);
      return;
    }

    pendingDollarRateRequests.delete(pendingRequestKey);

    const date = new Date();

    if (pendingDollarRateRequest === "feesByMonth") {
      const feesTotal = await getFeesByMonth(chatId, date);

      await ctx.reply(messages.bot.feesByMonthTotal(getMonthTitle(date), formatMoney(feesTotal * dollarRate)));
      return;
    }

    const totals = await getCurrencyTotalsForMonth(chatId, date);

    if (totals.length === 0) {
      await ctx.reply(messages.bot.noExpensesInRange);
      return;
    }

    const arsTotal = totals.find((total) => total.currency === "ARS")?.total ?? 0;
    const usdTotal = totals.find((total) => total.currency === "USD")?.total ?? 0;
    const totalInUsd = arsTotal / dollarRate + usdTotal;

    await ctx.reply(
      messages.bot.totalByMonthToUsd(
        getMonthTitle(date),
        formatMoney(totalInUsd, "USD"),
        formatMoney(dollarRate),
      ),
    );
    return;
  }

  const parsed = parseExpense(rawText);

  if (!parsed) {
    await ctx.reply(messages.bot.invalidExpense);
    return;
  }

  const expense = await createExpense({
    userId,
    chatId,
    rawText,
    parsed,
  });

  await ctx.reply(
    messages.bot.expenseSaved(
      expense.description,
      formatMoney(expense.amount, expense.currency),
      formatCategory(expense),
    ),
  );
};
