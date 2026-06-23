const DOLARITO_CRIPTO_URL = "https://www.dolarito.ar/cotizacion/dolar/cripto";

export interface DollarRate {
  value: number;
  sourceUrl: string;
  fetchedAt: string;
}

const normalizeHtmlText = (html: string): string => {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
};

const parseArgentineNumber = (value: string): number => {
  return Number(value.replace(/\./g, "").replace(",", "."));
};

const parseSellingPrice = (html: string): number | null => {
  const text = normalizeHtmlText(html);
  const match = text.match(/Vend[ée]\s+a:\s*\$?\s*([\d.]+,\d{2})/i);

  if (!match) {
    return null;
  }

  const parsedValue = parseArgentineNumber(match[1]);

  return Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : null;
};

export const getCriptoDollarSellingRate = async (): Promise<DollarRate> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(DOLARITO_CRIPTO_URL, {
      headers: {
        Accept: "text/html",
        "User-Agent": "expense-bot/1.0",
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Dolarito request failed: ${response.status}`);
    }

    const html = await response.text();
    const value = parseSellingPrice(html);

    if (value === null) {
      throw new Error("Could not parse Dolarito selling price");
    }

    return {
      value,
      sourceUrl: DOLARITO_CRIPTO_URL,
      fetchedAt: new Date().toISOString(),
    };
  } finally {
    clearTimeout(timeoutId);
  }
};
