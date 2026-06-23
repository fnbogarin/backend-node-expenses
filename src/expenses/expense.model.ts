import { Schema, model } from "mongoose";

import { expenseCategories } from "./expense.category";
import type { Expense } from "./expense.types";

const expenseSchema = new Schema<Expense>(
  {
    userId: {
      type: Number,
      required: true,
      index: true,
    },
    chatId: {
      type: Number,
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      enum: expenseCategories,
      default: "other",
      index: true,
    },
    currency: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      default: "ARS",
    },
    rawText: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: true,
  },
);

export const ExpenseModel = model<Expense>("Expense", expenseSchema);
