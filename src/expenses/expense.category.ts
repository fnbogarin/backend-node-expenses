import type { ExpenseCategory } from "./expense.types";
import { ExpenseCategoryKeywordModel } from "./expense-category-keyword.model";

export interface ExpenseCategoryKeywordRule {
  category: ExpenseCategory;
  keywords: string[];
  source?: "built-in" | "custom";
}

export const expenseCategories: ExpenseCategory[] = [
  "groceries",
  "dining",
  "delivery",
  "fuel",
  "transport",
  "health",
  "services",
  "construction",
  "kiosk",
  "family",
  "debt_payments",
  "fees",
  "other",
];

export const normalizeCategoryText = (value: string): string => {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
};

export const normalizeCategoryName = (category: string): ExpenseCategory => {
  return normalizeCategoryText(category)
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
};

export const normalizeCategoryKeyword = (keyword: string): string => {
  return normalizeCategoryText(keyword).trim().replace(/\s+/g, " ");
};

const getUniqueKeywords = (keywords: string[]): string[] => {
  return [...new Set(keywords.map(normalizeCategoryKeyword).filter(Boolean))];
};

export const categoryKeywords: ExpenseCategoryKeywordRule[] = [
  {
    category: "fuel",
    keywords: ["axion", "ypf", "shell", "puma", "nafta", "combustible", "jisahiper"],
  },
  {
    category: "delivery",
    keywords: ["pedidosya", "rappi", "delivery"],
  },
  {
    category: "groceries",
    keywords: [
      "la esperanza",
      "hiper",
      "super",
      "supermercado",
      "carniceria",
      "verduleria",
      "almacen",
      "despensa",
      "coto",
      "disco",
      "jumbo",
      "carrefour",
      "dia",
      "vea",
    ],
  },
  {
    category: "dining",
    keywords: [
      "brews",
      "delidrinks",
      "bar",
      "resto",
      "restaurant",
      "salida",
      "cafe",
      "cerveza",
      "comida",
      "almuerzo",
      "cena",
      "helado",
    ],
  },
  {
    category: "transport",
    keywords: ["taxi", "uber", "cabify", "bondi", "colectivo", "sube", "peaje", "estacionamiento"],
  },
  {
    category: "health",
    keywords: ["farmacia", "medico", "doctor", "odontologo", "salud"],
  },
  {
    category: "services",
    keywords: ["luz", "gas", "agua", "internet", "telefono", "alquiler", "expensas", "servicio"],
  },
  {
    category: "construction",
    keywords: [
      "construccion",
      "construccion revoque",
      "materiales",
      "materiales construccion",
      "revoque",
      "externo",
      "cemento",
      "bolsas cemento",
    ],
  },
  {
    category: "kiosk",
    keywords: ["kiosko"],
  },
  {
    category: "family",
    keywords: ["juanfra", "viole"],
  },
  {
    category: "debt_payments",
    keywords: [
      "mercadopago",
      "mercado pago",
      "rebanking",
      "tarjeta de credito",
      "tarjeta",
      "credito",
      "credit card",
      "prestamo",
      "prestamos",
      "loan",
      "loans",
      "deuda",
      "deudas",
      "financiacion",
      "cuota",
      "cuotas",
    ],
  },
  {
    category: "fees",
    keywords: ["comision", "comisiones", "fee", "fees", "transfer fee", "transfer fees"],
  },
  {
    category: "other",
    keywords: ["otros"],
  },
];

export const categorizeExpense = (description: string): ExpenseCategory => {
  const normalizedDescription = normalizeCategoryText(description);
  const match = categoryKeywords.find(({ keywords }) =>
    keywords.some((keyword) => normalizedDescription.includes(normalizeCategoryKeyword(keyword))),
  );

  return match?.category ?? "other";
};

export const listCustomCategoryKeywords = async (): Promise<ExpenseCategoryKeywordRule[]> => {
  const categories = await ExpenseCategoryKeywordModel.find().sort({ category: 1 }).lean().exec();

  return categories.map((category) => ({
    category: category.category,
    keywords: getUniqueKeywords(category.keywords),
    source: "custom",
  }));
};

export const listCategoryKeywordRules = async (): Promise<ExpenseCategoryKeywordRule[]> => {
  return [
    ...categoryKeywords.map((rule) => ({
      category: rule.category,
      keywords: getUniqueKeywords(rule.keywords),
      source: "built-in" as const,
    })),
    ...(await listCustomCategoryKeywords()),
  ];
};

export const listAvailableCategories = async (): Promise<ExpenseCategory[]> => {
  const customCategories = await listCustomCategoryKeywords();

  return [
    ...expenseCategories,
    ...customCategories
      .map((rule) => rule.category)
      .filter((category) => !expenseCategories.includes(category)),
  ];
};

export const categorizeExpenseWithCustomKeywords = async (description: string): Promise<ExpenseCategory> => {
  const normalizedDescription = normalizeCategoryText(description);
  const customRules = await listCustomCategoryKeywords();
  const match = [...categoryKeywords, ...customRules].find(({ keywords }) =>
    keywords.some((keyword) => normalizedDescription.includes(normalizeCategoryKeyword(keyword))),
  );

  return match?.category ?? "other";
};

export const saveCustomCategoryKeywords = async (
  category: string,
  keywords: string[],
): Promise<ExpenseCategoryKeywordRule> => {
  const normalizedCategory = normalizeCategoryName(category);
  const normalizedKeywords = getUniqueKeywords(keywords);

  if (!normalizedCategory || normalizedKeywords.length === 0) {
    throw new Error("Invalid category keyword payload");
  }

  const savedCategory = await ExpenseCategoryKeywordModel.findOneAndUpdate(
    { category: normalizedCategory },
    { category: normalizedCategory, keywords: normalizedKeywords },
    { new: true, runValidators: true, upsert: true },
  )
    .lean()
    .exec();

  return {
    category: savedCategory.category,
    keywords: getUniqueKeywords(savedCategory.keywords),
    source: "custom",
  };
};

export const deleteCustomCategoryKeywords = async (category: string): Promise<boolean> => {
  const normalizedCategory = normalizeCategoryName(category);

  if (!normalizedCategory) {
    return false;
  }

  const result = await ExpenseCategoryKeywordModel.deleteOne({ category: normalizedCategory }).exec();

  return result.deletedCount > 0;
};
