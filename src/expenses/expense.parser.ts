import type { ExpenseParserResult } from "./expense.types";
import { messages } from "../i18n/es";

const amountPattern = /(?:^|\s)([+-]?)\s*([$€£])?\s*(\d+(?:[.,]\d{1,2})?)(?:\s*(ARS|USD|EUR|GBP))?(?:\s|$)/i;

const currencyBySymbol: Record<string, string> = {
  $: "ARS",
  "€": "EUR",
  "£": "GBP",
};

export const parseExpense = (text: string): ExpenseParserResult | null => {
  const normalizedText = text.trim().replace(/\s+/g, " ");

  if (!normalizedText) {
    return null;
  }

  const match = normalizedText.match(amountPattern);

  if (!match || match.index === undefined) {
    return null;
  }

  const [matchedText, sign, symbol, amountText, currencyText] = match;
  const amount = Number(`${sign}${amountText.replace(",", ".")}`);

  if (!Number.isFinite(amount) || amount === 0) {
    return null;
  }

  const description = `${normalizedText.slice(0, match.index)} ${normalizedText.slice(match.index + matchedText.length)}`
    .trim()
    .replace(/\s+/g, " ");

  return {
    amount,
    description: description || messages.expenses.defaultDescription,
    currency: currencyText?.toUpperCase() ?? currencyBySymbol[symbol] ?? "ARS",
  };
};
