import type { ExpenseCategory } from "./expense.types";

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

const normalizeDescription = (description: string): string => {
  return description
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
};

export const categoryKeywords: Array<{
  category: ExpenseCategory;
  keywords: string[];
}> = [
  {
    category: "fuel",
    keywords: ["axion", "ypf", "shell", "puma", "nafta", "combustible","jisahiper"],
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
  const normalizedDescription = normalizeDescription(description);
  const match = categoryKeywords.find(({ keywords }) =>
    keywords.some((keyword) => normalizedDescription.includes(keyword)),
  );

  return match?.category ?? "other";
};
