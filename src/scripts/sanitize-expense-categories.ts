import { connectMongo, disconnectMongo } from "../db/mongo";
import { categorizeExpenseWithCustomKeywords } from "../expenses/expense.category";
import { ExpenseModel } from "../expenses/expense.model";

const missingCategoryFilter = {
  $or: [{ category: { $exists: false } }, { category: null }, { category: "" }],
};

const sanitizeExpenseCategories = async (): Promise<void> => {
  await connectMongo();

  const expenses = await ExpenseModel.find(missingCategoryFilter)
    .select({ _id: 1, description: 1 })
    .lean()
    .exec();

  if (expenses.length === 0) {
    console.log("No expenses without category found.");
    return;
  }

  const result = await ExpenseModel.bulkWrite(
    await Promise.all(expenses.map(async (expense) => ({
      updateOne: {
        filter: { _id: expense._id },
        update: {
          $set: {
            category: await categorizeExpenseWithCustomKeywords(expense.description),
          },
        },
      },
    }))),
  );

  console.log(`Sanitized ${result.modifiedCount} expenses with missing categories.`);
};

sanitizeExpenseCategories()
  .catch((error) => {
    console.error("Failed to sanitize expense categories", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectMongo();
  });
