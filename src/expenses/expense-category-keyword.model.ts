import { Schema, model } from "mongoose";

import type { ExpenseCategoryKeyword } from "./expense.types";

const expenseCategoryKeywordSchema = new Schema<ExpenseCategoryKeyword>(
  {
    category: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      index: true,
    },
    keywords: {
      type: [String],
      required: true,
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

export const ExpenseCategoryKeywordModel = model<ExpenseCategoryKeyword>(
  "ExpenseCategoryKeyword",
  expenseCategoryKeywordSchema,
);
