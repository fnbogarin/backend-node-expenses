import { connectMongo, disconnectMongo } from "../db/mongo";
import { categoryKeywords, expenseCategories } from "../expenses/expense.category";
import { ExpenseModel } from "../expenses/expense.model";
import type { ExpenseCategory } from "../expenses/expense.types";

interface ScriptOptions {
  chatId?: number;
  from?: Date;
  to?: Date;
  limit: number;
  minCount: number;
  minLength: number;
}

interface WordStats {
  count: number;
  examples: Set<string>;
}

interface ExpenseSummary {
  description: string;
  category?: ExpenseCategory | null;
}

const stopWords = new Set([
  "a",
  "al",
  "con",
  "de",
  "del",
  "el",
  "en",
  "la",
  "las",
  "lo",
  "los",
  "para",
  "por",
  "un",
  "una",
  "unas",
  "unos",
  "y",
  "ars",
  "peso",
  "pesos",
]);

const knownCategories = new Set<ExpenseCategory>(expenseCategories);

const normalizeText = (value: string): string => {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
};

const tokenizeDescription = (description: string, minLength: number): string[] => {
  return normalizeText(description)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= minLength && !stopWords.has(word) && !/^\d+$/.test(word));
};

const parseDate = (value: string, optionName: string): Date => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid ${optionName} date: ${value}`);
  }

  return date;
};

const parseOptions = (): ScriptOptions => {
  const options: ScriptOptions = {
    limit: 10,
    minCount: 2,
    minLength: 3,
  };

  for (const argument of process.argv.slice(2)) {
    const [name, value] = argument.split("=");

    if (!name.startsWith("--") || !value?.trim()) {
      throw new Error(`Invalid argument: ${argument}. Use --name=value.`);
    }

    switch (name) {
      case "--chat-id":
        options.chatId = Number(value);
        break;
      case "--from":
        options.from = parseDate(value, "--from");
        break;
      case "--to":
        options.to = parseDate(value, "--to");
        break;
      case "--limit":
        options.limit = Number(value);
        break;
      case "--min-count":
        options.minCount = Number(value);
        break;
      case "--min-length":
        options.minLength = Number(value);
        break;
      default:
        throw new Error(`Unknown argument: ${name}`);
    }
  }

  if (options.chatId !== undefined && !Number.isInteger(options.chatId)) {
    throw new Error("--chat-id must be an integer.");
  }

  if (!Number.isInteger(options.limit) || options.limit <= 0) {
    throw new Error("--limit must be a positive integer.");
  }

  if (!Number.isInteger(options.minCount) || options.minCount <= 0) {
    throw new Error("--min-count must be a positive integer.");
  }

  if (!Number.isInteger(options.minLength) || options.minLength <= 0) {
    throw new Error("--min-length must be a positive integer.");
  }

  return options;
};

const addWord = (words: Map<string, WordStats>, word: string, description: string): void => {
  const stats = words.get(word) ?? { count: 0, examples: new Set<string>() };

  stats.count += 1;

  if (stats.examples.size < 3) {
    stats.examples.add(description);
  }

  words.set(word, stats);
};

const formatFilter = (options: ScriptOptions): Record<string, unknown> => {
  const filter: Record<string, unknown> = {};

  if (options.chatId !== undefined) {
    filter.chatId = options.chatId;
  }

  if (options.from || options.to) {
    filter.createdAt = {
      ...(options.from ? { $gte: options.from } : {}),
      ...(options.to ? { $lt: options.to } : {}),
    };
  }

  return filter;
};

const existingKeywordsByCategory = new Map(
  categoryKeywords.map(({ category, keywords }) => [category, new Set(keywords.map(normalizeText))]),
);

const allExistingKeywords = new Set(categoryKeywords.flatMap(({ keywords }) => keywords.map(normalizeText)));
const allExistingKeywordParts = new Set(
  [...allExistingKeywords].flatMap((keyword) => keyword.split(/\s+/).filter(Boolean)),
);

const isKnownKeyword = (keyword: string): boolean => {
  return allExistingKeywords.has(keyword) || (!keyword.includes(" ") && allExistingKeywordParts.has(keyword));
};

const expenseMatchesKeyword = (expense: ExpenseSummary, keyword: string): boolean => {
  return normalizeText(expense.description).includes(keyword);
};

const buildStats = (expenses: ExpenseSummary[], minLength: number): Map<string, WordStats> => {
  const stats = new Map<string, WordStats>();

  for (const expense of expenses) {
    const tokens = tokenizeDescription(expense.description, minLength);

    for (const word of new Set(tokens)) {
      addWord(stats, word, expense.description);
    }

    for (let index = 0; index < tokens.length - 1; index += 1) {
      addWord(stats, `${tokens[index]} ${tokens[index + 1]}`, expense.description);
    }
  }

  return stats;
};

const getTopStats = (stats: Map<string, WordStats>, options: ScriptOptions): Array<[string, WordStats]> => {
  return [...stats.entries()]
    .filter(([keyword, keywordStats]) => keywordStats.count >= options.minCount && !isKnownKeyword(keyword))
    .sort(([leftKeyword, leftStats], [rightKeyword, rightStats]) => {
      const countDiff = rightStats.count - leftStats.count;

      return countDiff === 0 ? leftKeyword.localeCompare(rightKeyword) : countDiff;
    })
    .slice(0, options.limit);
};

const printKeywordSuggestions = (category: ExpenseCategory, suggestions: Array<[string, WordStats]>): void => {
  if (suggestions.length === 0) {
    return;
  }

  const existingKeywords = [...(existingKeywordsByCategory.get(category) ?? [])].join(", ");

  console.log(`\n${category}`);
  console.log(`Current keywords: ${existingKeywords || "none"}`);
  console.log(`Suggested additions: ${suggestions.map(([keyword]) => `"${keyword}"`).join(", ")}`);

  for (const [keyword, stats] of suggestions) {
    console.log(`- "${keyword}" appears in ${stats.count} expense descriptions`);
    console.log(`  examples: ${[...stats.examples].join(" | ")}`);
  }
};

const printNewCategoryCandidates = (expenses: ExpenseSummary[], options: ScriptOptions): void => {
  const stats = buildStats(expenses, options.minLength);
  const candidates = getTopStats(stats, options);

  console.log("\nSuggested new category candidates");

  if (candidates.length === 0) {
    console.log("No strong new category candidates found with the current filters.");
    return;
  }

  for (const [keyword, keywordStats] of candidates) {
    const relatedKeywords = getTopStats(
      buildStats(
        expenses.filter((expense) => expenseMatchesKeyword(expense, keyword)),
        options.minLength,
      ),
      { ...options, limit: 5 },
    )
      .map(([relatedKeyword]) => relatedKeyword)
      .filter((relatedKeyword) => relatedKeyword !== keyword);

    console.log(`\nCandidate: "${keyword}"`);
    console.log(`Suggested new category name: ${keyword.replace(/\s+/g, "_")}`);
    console.log(`Suggested keywords: ${[keyword, ...relatedKeywords].map((item) => `"${item}"`).join(", ")}`);
    console.log(`Matched expenses: ${keywordStats.count}`);
    console.log(`Examples: ${[...keywordStats.examples].join(" | ")}`);
  }
};

const suggestExpenseCategories = async (): Promise<void> => {
  const options = parseOptions();
  const filter = formatFilter(options);

  await connectMongo();

  const expenses = await ExpenseModel.find(filter)
    .select({ description: 1, category: 1 })
    .lean()
    .exec();

  if (expenses.length === 0) {
    console.log("No expenses found for the selected filters.");
    return;
  }

  const expenseSummaries: ExpenseSummary[] = expenses.map((expense) => ({
    description: expense.description,
    category: knownCategories.has(expense.category) ? expense.category : "other",
  }));

  console.log(`Analyzed ${expenseSummaries.length} expenses.`);
  console.log(`Filter: ${JSON.stringify(filter)}`);
  console.log(`Minimum matches per suggestion: ${options.minCount}`);

  console.log("\nSuggested keywords to add to existing categories");

  let printedExistingCategory = false;

  for (const category of expenseCategories.filter((category) => category !== "other")) {
    const categoryExpenses = expenseSummaries.filter((expense) => expense.category === category);
    const suggestions = getTopStats(buildStats(categoryExpenses, options.minLength), options);

    if (suggestions.length > 0) {
      printedExistingCategory = true;
      printKeywordSuggestions(category, suggestions);
    }
  }

  if (!printedExistingCategory) {
    console.log("No keyword additions found for existing categories with the current filters.");
  }

  printNewCategoryCandidates(
    expenseSummaries.filter((expense) => expense.category === "other"),
    options,
  );
};

suggestExpenseCategories()
  .catch((error) => {
    console.error("Failed to suggest expense categories", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectMongo();
  });
