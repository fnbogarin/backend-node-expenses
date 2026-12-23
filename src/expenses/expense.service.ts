import type { FilterQuery } from "mongoose";

import { ExpenseModel } from "./expense.model";
import { categorizeExpenseWithCustomKeywords } from "./expense.category";
import type {
  CreateExpenseInput,
  Expense,
  ExpenseCategoryPercentage,
  ExpenseCategoryTotal,
  ExpenseCurrencyTotal,
  ExpenseEditorInput,
  ExpenseQueryFilters,
} from "./expense.types";

const getChatMatch = (chatId?: number): { chatId?: number } => {
  return chatId === undefined ? {} : { chatId };
};

const escapeRegex = (value: string): string => {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

const buildExpenseFilter = (filters: ExpenseQueryFilters = {}): FilterQuery<Expense> => {
  const query: FilterQuery<Expense> = {
    ...getChatMatch(filters.chatId),
  };

  if (filters.startDate || filters.endDate) {
    query.createdAt = {
      ...(filters.startDate ? { $gte: filters.startDate } : {}),
      ...(filters.endDate ? { $lt: filters.endDate } : {}),
    };
  }

  const search = filters.search?.trim();

  if (search) {
    const regex = escapeRegex(search);

    query.$or = [
      { description: { $regex: regex, $options: "i" } },
      { category: { $regex: regex, $options: "i" } },
      {
        $expr: {
          $regexMatch: {
            input: { $toString: "$amount" },
            regex,
            options: "i",
          },
        },
      },
    ];
  }

  return query;
};

export const createExpense = async (input: CreateExpenseInput): Promise<Expense> => {
  const category = await categorizeExpenseWithCustomKeywords(input.parsed.description);

  return ExpenseModel.create({
    userId: input.userId,
    chatId: input.chatId,
    amount: input.parsed.amount,
    description: input.parsed.description,
    category,
    currency: input.parsed.currency,
    rawText: input.rawText,
  });
};

export const createExpenseFromEditor = async (input: ExpenseEditorInput): Promise<Expense> => {
  return ExpenseModel.create({
    userId: input.userId ?? 0,
    chatId: input.chatId ?? 0,
    amount: input.amount,
    description: input.description,
    category: input.category,
    currency: "ARS",
    rawText: `${input.description} ${input.amount}`,
  });
};

export const updateExpenseFromEditor = async (
  expenseId: string,
  input: ExpenseEditorInput,
): Promise<Expense | null> => {
  return ExpenseModel.findByIdAndUpdate(
    expenseId,
    {
      amount: input.amount,
      description: input.description,
      category: input.category,
      rawText: `${input.description} ${input.amount}`,
    },
    {
      new: true,
      runValidators: true,
    },
  ).exec();
};

export const listRecentExpenses = async (
  input?: number | ExpenseQueryFilters,
  limit = 10,
): Promise<Expense[]> => {
  const filters = typeof input === "number" ? { chatId: input } : input;

  return ExpenseModel.find(buildExpenseFilter(filters)).sort({ createdAt: -1 }).limit(limit).exec();
};

export const listExpensesForDay = async (chatId: number, date = new Date()): Promise<Expense[]> => {
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date(startOfDay);
  endOfDay.setDate(endOfDay.getDate() + 1);

  return ExpenseModel.find({
    chatId,
    createdAt: { $gte: startOfDay, $lt: endOfDay },
  })
    .sort({ createdAt: -1 })
    .exec();
};

export const listExpensesForMonth = async (chatId: number, date = new Date()): Promise<Expense[]> => {
  const startOfMonth = new Date(date.getFullYear(), date.getMonth(), 1);
  const endOfMonth = new Date(date.getFullYear(), date.getMonth() + 1, 1);

  return ExpenseModel.find({
    chatId,
    createdAt: { $gte: startOfMonth, $lt: endOfMonth },
  })
    .sort({ createdAt: -1 })
    .exec();
};

export const listTopExpenses = async (chatId: number, limit = 10): Promise<Expense[]> => {
  return ExpenseModel.find({ chatId }).sort({ amount: -1, createdAt: -1 }).limit(limit).exec();
};

export const getCategoryTotalsForRange = async (
  chatId: number,
  startDate: Date,
  endDate: Date,
): Promise<ExpenseCategoryTotal[]> => {
  const results = await ExpenseModel.aggregate<{
    _id: {
      category?: ExpenseCategoryTotal["category"] | null;
      currency?: string | null;
    };
    total: number;
  }>([
    {
      $match: {
        chatId,
        createdAt: { $gte: startDate, $lt: endDate },
      },
    },
    {
      $group: {
        _id: {
          category: { $ifNull: ["$category", "other"] },
          currency: { $ifNull: ["$currency", "ARS"] },
        },
        total: { $sum: "$amount" },
      },
    },
  ]);

  return results.map((result) => ({
    category: result._id.category ?? "other",
    currency: result._id.currency ?? "ARS",
    total: result.total,
  }));
};

export const getCategoryPercentages = async (
  filters: ExpenseQueryFilters = {},
): Promise<ExpenseCategoryPercentage[]> => {
  const results = await ExpenseModel.aggregate<{
    _id: { category?: ExpenseCategoryTotal["category"] | null; currency?: string | null };
    total: number;
  }>([
    { $match: buildExpenseFilter(filters) },
    {
      $group: {
        _id: {
          category: { $ifNull: ["$category", "other"] },
          currency: { $ifNull: ["$currency", "ARS"] },
        },
        total: { $sum: "$amount" },
      },
    },
  ]);

  const totalsByCurrency = results.reduce<Map<string, number>>((totals, result) => {
    const currency = result._id.currency ?? "ARS";
    totals.set(currency, (totals.get(currency) ?? 0) + result.total);
    return totals;
  }, new Map());

  return results
    .map((result) => {
      const currency = result._id.currency ?? "ARS";
      const total = result.total;

      return {
        category: result._id.category ?? "other",
        currency,
        total,
        percentage: (total / (totalsByCurrency.get(currency) ?? total)) * 100,
      };
    })
    .sort((left, right) => left.currency.localeCompare(right.currency) || right.total - left.total);
};

export const getCategoryTotalsForDay = async (
  chatId: number,
  date = new Date(),
): Promise<ExpenseCategoryTotal[]> => {
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date(startOfDay);
  endOfDay.setDate(endOfDay.getDate() + 1);

  return getCategoryTotalsForRange(chatId, startOfDay, endOfDay);
};

export const getCategoryTotalsForMonth = async (
  chatId: number,
  date = new Date(),
): Promise<ExpenseCategoryTotal[]> => {
  const startOfMonth = new Date(date.getFullYear(), date.getMonth(), 1);
  const endOfMonth = new Date(date.getFullYear(), date.getMonth() + 1, 1);

  return getCategoryTotalsForRange(chatId, startOfMonth, endOfMonth);
};

export const getCurrencyTotalsForMonth = async (
  chatId?: number,
  date = new Date(),
): Promise<ExpenseCurrencyTotal[]> => {
  const startOfMonth = new Date(date.getFullYear(), date.getMonth(), 1);
  const endOfMonth = new Date(date.getFullYear(), date.getMonth() + 1, 1);

  return getCurrencyTotals({
    chatId,
    startDate: startOfMonth,
    endDate: endOfMonth,
  });
};

export const getCurrencyTotals = async (
  filters: ExpenseQueryFilters = {},
): Promise<ExpenseCurrencyTotal[]> => {
  const results = await ExpenseModel.aggregate<{
    _id?: string | null;
    total: number;
  }>([
    {
      $match: buildExpenseFilter(filters),
    },
    {
      $group: {
        _id: { $ifNull: ["$currency", "ARS"] },
        total: { $sum: "$amount" },
      },
    },
  ]);

  return results.map((result) => ({
    currency: result._id ?? "ARS",
    total: result.total,
  }));
};

export const countExpenses = async (filters: ExpenseQueryFilters = {}): Promise<number> => {
  return ExpenseModel.countDocuments(buildExpenseFilter(filters)).exec();
};

export const countExpensesForMonth = async (chatId?: number, date = new Date()): Promise<number> => {
  const startOfMonth = new Date(date.getFullYear(), date.getMonth(), 1);
  const endOfMonth = new Date(date.getFullYear(), date.getMonth() + 1, 1);

  return countExpenses({
    chatId,
    startDate: startOfMonth,
    endDate: endOfMonth,
  });
};

export const getFeesByMonth = async (chatId: number, date = new Date()): Promise<number> => {
  const startOfMonth = new Date(date.getFullYear(), date.getMonth(), 1);
  const endOfMonth = new Date(date.getFullYear(), date.getMonth() + 1, 1);

  const [result] = await ExpenseModel.aggregate<{ total: number }>([
    {
      $match: {
        chatId,
        category: "fees",
        createdAt: { $gte: startOfMonth, $lt: endOfMonth },
      },
    },
    {
      $group: {
        _id: null,
        total: { $sum: "$amount" },
      },
    },
  ]);

  return result?.total ?? 0;
};

export const getCategoryTotalsForYear = async (
  chatId: number,
  date = new Date(),
): Promise<ExpenseCategoryTotal[]> => {
  const startOfYear = new Date(date.getFullYear(), 0, 1);
  const endOfYear = new Date(date.getFullYear() + 1, 0, 1);

  return getCategoryTotalsForRange(chatId, startOfYear, endOfYear);
};

export const getTodayTotal = async (chatId: number): Promise<number> => {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [result] = await ExpenseModel.aggregate<{ total: number }>([
    {
      $match: {
        chatId,
        createdAt: { $gte: startOfDay },
      },
    },
    {
      $group: {
        _id: null,
        total: { $sum: "$amount" },
      },
    },
  ]);

  return result?.total ?? 0;
};
