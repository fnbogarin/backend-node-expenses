import { Router } from "express";
import { Types } from "mongoose";

import {
  countExpenses,
  createExpenseFromEditor,
  getCategoryPercentages,
  getCurrencyTotals,
  listRecentExpenses,
  updateExpenseFromEditor,
} from "./expense.service";
import {
  deleteCustomCategoryKeywords,
  listCategoryKeywordRules,
  listAvailableCategories,
  normalizeCategoryName,
  saveCustomCategoryKeywords,
} from "./expense.category";
import { getCriptoDollarSellingRate } from "./dollar-rate.service";
import type { Expense, ExpenseEditorInput, ExpenseQueryFilters } from "./expense.types";

const router = Router();

const parseOptionalPositiveInteger = (value: unknown): number | null | undefined => {
  if (value === undefined) {
    return undefined;
  }

  if (Array.isArray(value)) {
    return null;
  }

  const parsed = Number(value);

  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const parseLimit = (value: unknown): number | null => {
  if (value === undefined) {
    return 10;
  }

  if (Array.isArray(value)) {
    return null;
  }

  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null;
  }

  return Math.min(parsed, 100);
};

const parseOptionalDate = (value: unknown): Date | null | undefined => {
  if (value === undefined) {
    return undefined;
  }

  if (Array.isArray(value)) {
    return null;
  }

  if (typeof value !== "string") {
    return null;
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
};

const parseOptionalSearch = (value: unknown): string | null | undefined => {
  if (value === undefined) {
    return undefined;
  }

  if (Array.isArray(value)) {
    return null;
  }

  if (typeof value !== "string") {
    return null;
  }

  const search = value.trim();

  return search || undefined;
};

const parseRequiredDescription = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  const description = value.trim();

  return description || null;
};

const parseRequiredAmount = (value: unknown): number | null => {
  const amount = Number(value);

  return Number.isFinite(amount) && amount > 0 ? amount : null;
};

const parseRequiredCategory = (value: unknown): ExpenseEditorInput["category"] | null => {
  if (typeof value !== "string") {
    return null;
  }

  const category = normalizeCategoryName(value);

  return category || null;
};

const parseRequiredKeywords = (value: unknown): string[] | null => {
  if (typeof value === "string") {
    return value
      .split(",")
      .map((keyword) => keyword.trim())
      .filter(Boolean);
  }

  if (!Array.isArray(value) || !value.every((keyword) => typeof keyword === "string")) {
    return null;
  }

  return value.map((keyword) => keyword.trim()).filter(Boolean);
};

const parseCategoryKeywordInput = (body: { category?: unknown; keywords?: unknown }): {
  category: string;
  keywords: string[];
} | null => {
  const category = parseRequiredCategory(body.category);
  const keywords = parseRequiredKeywords(body.keywords);

  if (!category || !keywords || keywords.length === 0) {
    return null;
  }

  return { category, keywords };
};

const parseExpenseEditorInput = (body: {
  amount?: unknown;
  category?: unknown;
  chatId?: unknown;
  description?: unknown;
  userId?: unknown;
}): ExpenseEditorInput | null => {
  const amount = parseRequiredAmount(body.amount);
  const category = parseRequiredCategory(body.category);
  const chatId = parseOptionalPositiveInteger(body.chatId);
  const description = parseRequiredDescription(body.description);
  const userId = parseOptionalPositiveInteger(body.userId);

  if (
    amount === null ||
    category === null ||
    chatId === null ||
    description === null ||
    userId === null
  ) {
    return null;
  }

  return {
    amount,
    category,
    chatId,
    description,
    userId,
  };
};

const getDefaultMonthRange = (date: Date): { startDate: Date; endDate: Date } => {
  return {
    startDate: new Date(date.getFullYear(), date.getMonth(), 1),
    endDate: new Date(date.getFullYear(), date.getMonth() + 1, 1),
  };
};

const formatDate = (date: Date): string => {
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
};

const getPeriodLabel = (startDate: Date, endDate: Date): string => {
  const inclusiveEndDate = new Date(endDate);
  inclusiveEndDate.setDate(inclusiveEndDate.getDate() - 1);

  if (formatDate(startDate) === formatDate(inclusiveEndDate)) {
    return formatDate(startDate);
  }

  return `${formatDate(startDate)} - ${formatDate(inclusiveEndDate)}`;
};

const parseFilters = (query: {
  chatId?: unknown;
  search?: unknown;
  startDate?: unknown;
  endDate?: unknown;
}): { filters: ExpenseQueryFilters; periodLabel: string } | null => {
  const chatId = parseOptionalPositiveInteger(query.chatId);
  const search = parseOptionalSearch(query.search);
  const parsedStartDate = parseOptionalDate(query.startDate);
  const parsedEndDate = parseOptionalDate(query.endDate);

  if (chatId === null || search === null || parsedStartDate === null || parsedEndDate === null) {
    return null;
  }

  const defaultRange = getDefaultMonthRange(new Date());
  const startDate = parsedStartDate ?? defaultRange.startDate;
  const endDate = parsedEndDate ?? defaultRange.endDate;

  if (startDate >= endDate) {
    return null;
  }

  return {
    filters: {
      chatId,
      search,
      startDate,
      endDate,
    },
    periodLabel: getPeriodLabel(startDate, endDate),
  };
};

const toApiExpense = (expense: Expense) => ({
  id: expense._id.toString(),
  amount: expense.amount,
  currency: expense.currency,
  description: expense.description,
  category: expense.category,
  createdAt: expense.createdAt.toISOString(),
});

router.get("/categories", async (_req, res, next) => {
  try {
    const [categories, rules] = await Promise.all([
      listAvailableCategories(),
      listCategoryKeywordRules(),
    ]);

    res.json({ categories, rules });
  } catch (error) {
    next(error);
  }
});

router.post("/categories", async (req, res, next) => {
  try {
    const input = parseCategoryKeywordInput(req.body);

    if (!input) {
      res.status(400).json({ error: "Invalid category payload" });
      return;
    }

    const rule = await saveCustomCategoryKeywords(input.category, input.keywords);
    const categories = await listAvailableCategories();

    res.status(201).json({ categories, rule });
  } catch (error) {
    next(error);
  }
});

router.patch("/categories/:category", async (req, res, next) => {
  try {
    const category = parseRequiredCategory(req.params.category);
    const keywords = parseRequiredKeywords(req.body.keywords);

    if (!category || !keywords || keywords.length === 0) {
      res.status(400).json({ error: "Invalid category payload" });
      return;
    }

    const rule = await saveCustomCategoryKeywords(category, keywords);
    const categories = await listAvailableCategories();

    res.json({ categories, rule });
  } catch (error) {
    next(error);
  }
});

router.delete("/categories/:category", async (req, res, next) => {
  try {
    const wasDeleted = await deleteCustomCategoryKeywords(req.params.category);

    if (!wasDeleted) {
      res.status(404).json({ error: "Category not found" });
      return;
    }

    res.sendStatus(204);
  } catch (error) {
    next(error);
  }
});

router.post("/expenses", async (req, res, next) => {
  try {
    const input = parseExpenseEditorInput(req.body);

    if (!input) {
      res.status(400).json({ error: "Invalid expense payload" });
      return;
    }

    const expense = await createExpenseFromEditor(input);

    res.status(201).json(toApiExpense(expense));
  } catch (error) {
    next(error);
  }
});

router.patch("/expenses/:expenseId", async (req, res, next) => {
  try {
    const { expenseId } = req.params;
    const input = parseExpenseEditorInput(req.body);

    if (!Types.ObjectId.isValid(expenseId) || !input) {
      res.status(400).json({ error: "Invalid expense payload" });
      return;
    }

    const expense = await updateExpenseFromEditor(expenseId, input);

    if (!expense) {
      res.status(404).json({ error: "Expense not found" });
      return;
    }

    res.json(toApiExpense(expense));
  } catch (error) {
    next(error);
  }
});

router.get("/expenses/recent", async (req, res, next) => {
  try {
    const parsedFilters = parseFilters(req.query);
    const limit = parseLimit(req.query.limit);

    if (!parsedFilters || limit === null) {
      res.status(400).json({ error: "Invalid query parameters" });
      return;
    }

    const expenses = await listRecentExpenses(parsedFilters.filters, limit);

    res.json(expenses.map(toApiExpense));
  } catch (error) {
    next(error);
  }
});

router.get("/expenses/summary/month", async (req, res, next) => {
  try {
    const parsedFilters = parseFilters(req.query);

    if (!parsedFilters) {
      res.status(400).json({ error: "Invalid query parameters" });
      return;
    }

    const [totalsByCurrency, totalCount] = await Promise.all([
      getCurrencyTotals(parsedFilters.filters),
      countExpenses(parsedFilters.filters),
    ]);

    res.json({
      monthLabel: parsedFilters.periodLabel,
      totalsByCurrency,
      totalCount,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/expenses/analytics/categories", async (req, res, next) => {
  try {
    const parsedFilters = parseFilters(req.query);

    if (!parsedFilters) {
      res.status(400).json({ error: "Invalid query parameters" });
      return;
    }

    const categories = await getCategoryPercentages(parsedFilters.filters);

    res.json({
      periodLabel: parsedFilters.periodLabel,
      categories,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/dollar/cripto", async (_req, res, next) => {
  try {
    const rate = await getCriptoDollarSellingRate();

    res.json(rate);
  } catch (error) {
    next(error);
  }
});

export const expenseApiRouter = router;
