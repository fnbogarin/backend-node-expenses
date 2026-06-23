import { connectMongo, disconnectMongo } from "../db/mongo";
import { categorizeExpense, expenseCategories } from "../expenses/expense.category";
import { ExpenseModel } from "../expenses/expense.model";
import type { ExpenseCategory } from "../expenses/expense.types";

interface ScriptOptions {
  all: boolean;
  chatId?: number;
  fromCategory?: ExpenseCategory;
  dryRun: boolean;
}

const knownCategories = new Set<ExpenseCategory>(expenseCategories);

const parseOptions = (): ScriptOptions => {
  const options: ScriptOptions = {
    all: false,
    fromCategory: "other",
    dryRun: false,
  };

  for (const argument of process.argv.slice(2)) {
    if (argument === "--all") {
      options.all = true;
      options.fromCategory = undefined;
      continue;
    }

    if (argument === "--dry-run") {
      options.dryRun = true;
      continue;
    }

    const [name, value] = argument.split("=");

    if (!name.startsWith("--") || !value?.trim()) {
      throw new Error(`Invalid argument: ${argument}. Use --name=value, --all, or --dry-run.`);
    }

    switch (name) {
      case "--chat-id":
        options.chatId = Number(value);
        break;
      case "--from-category":
        if (!knownCategories.has(value as ExpenseCategory)) {
          throw new Error(`Unknown category: ${value}`);
        }

        options.fromCategory = value as ExpenseCategory;
        options.all = false;
        break;
      default:
        throw new Error(`Unknown argument: ${name}`);
    }
  }

  if (options.chatId !== undefined && !Number.isInteger(options.chatId)) {
    throw new Error("--chat-id must be an integer.");
  }

  return options;
};

const formatFilter = (options: ScriptOptions): Record<string, unknown> => {
  const filter: Record<string, unknown> = {};

  if (!options.all && options.fromCategory) {
    filter.category = options.fromCategory;
  }

  if (options.chatId !== undefined) {
    filter.chatId = options.chatId;
  }

  return filter;
};

const recategorizeExpenses = async (): Promise<void> => {
  const options = parseOptions();
  const filter = formatFilter(options);

  await connectMongo();

  const expenses = await ExpenseModel.find(filter)
    .select({ _id: 1, description: 1, category: 1 })
    .lean()
    .exec();

  if (expenses.length === 0) {
    console.log("No expenses found for the selected filters.");
    return;
  }

  const recategorizations = expenses
    .map((expense) => ({
      _id: expense._id,
      description: expense.description,
      previousCategory: expense.category,
      nextCategory: categorizeExpense(expense.description),
    }))
    .filter((expense) => expense.previousCategory !== expense.nextCategory);

  if (recategorizations.length === 0) {
    console.log(`Checked ${expenses.length} expenses. No category changes needed.`);
    return;
  }

  console.log(`Checked ${expenses.length} expenses.`);
  console.log(`Filter: ${JSON.stringify(filter)}`);
  console.log(`${options.dryRun ? "Would recategorize" : "Recategorizing"} ${recategorizations.length} expenses.`);

  for (const expense of recategorizations.slice(0, 20)) {
    console.log(`- ${expense.description}: ${expense.previousCategory} -> ${expense.nextCategory}`);
  }

  if (recategorizations.length > 20) {
    console.log(`...and ${recategorizations.length - 20} more.`);
  }

  if (options.dryRun) {
    return;
  }

  const result = await ExpenseModel.collection.bulkWrite(
    recategorizations.map((expense) => ({
      updateOne: {
        filter: { _id: expense._id },
        update: {
          $set: {
            category: expense.nextCategory,
          },
        },
      },
    })),
  );

  console.log(`Updated ${result.modifiedCount} expenses. Only the category field was changed.`);
};

recategorizeExpenses()
  .catch((error) => {
    console.error("Failed to recategorize expenses", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectMongo();
  });
