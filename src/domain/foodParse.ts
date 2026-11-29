export type FoodUnit =
  "g" | "kg" | "oz" | "lb" | "ml" | "cup" | "tbsp" | "tsp" | "piece";

export interface ParsedIngredient {
  amount: number;
  unit: FoodUnit | null;
  /** Set when the unit is a weight, so no portion lookup is needed. */
  grams?: number;
  query: string;
  raw: string;
}

const UNICODE_FRACTIONS: Record<string, string> = {
  "½": "1/2",
  "⅓": "1/3",
  "⅔": "2/3",
  "¼": "1/4",
  "¾": "3/4",
  "⅕": "1/5",
  "⅛": "1/8",
  "⅜": "3/8",
  "⅝": "5/8",
  "⅞": "7/8",
};

const UNIT_WORDS: Record<string, FoodUnit> = {
  g: "g",
  gram: "g",
  grams: "g",
  kg: "kg",
  kilo: "kg",
  kilos: "kg",
  kilogram: "kg",
  kilograms: "kg",
  oz: "oz",
  ounce: "oz",
  ounces: "oz",
  lb: "lb",
  lbs: "lb",
  pound: "lb",
  pounds: "lb",
  ml: "ml",
  cup: "cup",
  cups: "cup",
  tbsp: "tbsp",
  tbsps: "tbsp",
  tablespoon: "tbsp",
  tablespoons: "tbsp",
  tsp: "tsp",
  tsps: "tsp",
  teaspoon: "tsp",
  teaspoons: "tsp",
  piece: "piece",
  pieces: "piece",
  pc: "piece",
  pcs: "piece",
};

const GRAMS_PER_UNIT: Partial<Record<FoodUnit, number>> = {
  g: 1,
  kg: 1000,
  oz: 28.3495,
  lb: 453.592,
};

// The bare fraction comes first so "1/4" is not read as "1" followed by "/4".
const NUMBER = String.raw`\d+/\d+|\d+(?:[.,]\d+)?(?:\s+\d+/\d+)?`;
const LEADING = new RegExp(
  String.raw`^(${NUMBER})\s*([a-z]+)?\.?\s*(?:of\s+)?(.*)$`,
  "i",
);
const TRAILING = new RegExp(
  String.raw`^(.*?)\s*(${NUMBER})\s*([a-z]+)?\.?$`,
  "i",
);

function toNumber(text: string): number {
  const [whole = "", fraction] = text.trim().split(/\s+/);
  const value = (part: string): number => {
    if (part.includes("/")) {
      const [top = 0, bottom = 1] = part.split("/").map(Number);
      return top / bottom;
    }
    return Number(part.replace(",", "."));
  };
  return fraction === undefined ? value(whole) : value(whole) + value(fraction);
}

function expandFractions(text: string): string {
  return text.replace(
    /(\d)?\s*([½⅓⅔¼¾⅕⅛⅜⅝⅞])/g,
    (_m, digit: string | undefined, glyph: string) =>
      `${digit ? `${digit} ` : ""}${UNICODE_FRACTIONS[glyph] ?? glyph}`,
  );
}

function build(
  raw: string,
  amountText: string,
  word: string | undefined,
  rest: string,
): ParsedIngredient | null {
  const unit = word ? (UNIT_WORDS[word.toLowerCase()] ?? null) : null;
  // A word that is not a unit ("2 eggs") belongs to the food name.
  const query = `${word && !unit ? `${word} ` : ""}${rest}`
    .replace(/^of\s+/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  const amount = toNumber(amountText);
  if (!query || !Number.isFinite(amount)) return null;
  const perUnit = unit ? GRAMS_PER_UNIT[unit] : undefined;
  const item: ParsedIngredient = { amount, unit, query, raw };
  if (perUnit !== undefined)
    item.grams = Math.round(amount * perUnit * 1000) / 1000;
  return item;
}

function parseItem(raw: string): ParsedIngredient | null {
  const text = expandFractions(raw).trim();
  const leading = LEADING.exec(text);
  if (leading) {
    const [, amountText = "", word, rest = ""] = leading;
    return build(raw, amountText, word, rest);
  }
  const trailing = TRAILING.exec(text);
  if (trailing) {
    const [, rest = "", amountText = "", word] = trailing;
    return build(raw, amountText, word, rest);
  }
  const query = text.toLowerCase().replace(/\s+/g, " ");
  return query ? { amount: 1, unit: null, query, raw } : null;
}

/** Splits free text such as "200 g chicken breast, 1.5 cups rice and 1 egg" into ingredient items. */
export function parseIngredientLine(text: string): ParsedIngredient[] {
  return (
    text
      // A comma between digits is a decimal comma ("1,5 cups"), not a separator.
      .split(/\n|;|(?<!\d),|,(?!\d)|\s+and\s+/i)
      .map((part) => part.trim())
      .filter(Boolean)
      .map(parseItem)
      .filter((item): item is ParsedIngredient => item !== null)
  );
}
