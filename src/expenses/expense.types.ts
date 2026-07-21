import type { Document, Types } from "mongoose";

export type ExpenseCategory = string;

export interface ExpenseCategoryKeyword {
  _id: Types.ObjectId;
  category: ExpenseCategory;
  keywords: string[];
  createdAt: Date;
  updatedAt: Date;
}

export type ExpenseCategoryKeywordDocument = ExpenseCategoryKeyword & Document;

export interface Expense {
  _id: Types.ObjectId;
  userId: number;
  chatId: number;
  amount: number;
  description: string;
  category: ExpenseCategory;
  currency: string;
  rawText: string;
  createdAt: Date;
  updatedAt: Date;
}

export type ExpenseDocument = Expense & Document;

export interface ExpenseParserResult {
  amount: number;
  description: string;
  currency: string;
}

export interface CreateExpenseInput {
  userId: number;
  chatId: number;
  rawText: string;
  parsed: ExpenseParserResult;
}

export interface ExpenseEditorInput {
  amount: number;
  description: string;
  category: ExpenseCategory;
  chatId?: number;
  userId?: number;
}

export interface ExpenseCategoryTotal {
  category: ExpenseCategory;
  currency: string;
  total: number;
}

export interface ExpenseCurrencyTotal {
  currency: string;
  total: number;
}

export interface ExpenseCategoryPercentage extends ExpenseCategoryTotal {
  percentage: number;
}

export interface ExpenseQueryFilters {
  chatId?: number;
  search?: string;
  startDate?: Date;
  endDate?: Date;
}
