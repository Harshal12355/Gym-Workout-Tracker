import { nutrientsFor, searchFoods, type Food, type FoodDb } from "./foodDb";
import {
  dateKey,
  scaleNutrients,
  sumNutrients,
  validateNutrients,
  type FoodEntry,
  type Nutrients,
  type Recipe,
} from "./nutrition";

export const maxEntryGrams = 5000;

/** One ingredient on the confirm list. Amounts stay as text so half-typed numbers like "1." survive. */
export interface DraftItem {
  key: string;
  label: string;
  food: Food | null;
  gramsText: string;
  /** Index into food.portions, or null when the grams are typed. */
  portion: number | null;
  /** How many of the chosen portion's unit. */
  countText: string;
  /** Set when the starting amount is an estimate the person should check. */
  hint?: string;
  /** Barcode of a scanned product; logged as the entry's ref with source "barcode". */
  barcode?: string;
}

/** What either reader (AI or local) found in one part of the meal text. */
export interface Reading {
  name: string;
  query: string;
  grams: number | null;
  amount: number | null;
  unit: string | null;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/** USDA portion labels start with a quantity ("0.5 breast", "1 cup"); grams cover that quantity. */
function portionQuantity(label: string): number {
  const quantity = parseFloat(label);
  return quantity > 0 ? quantity : 1;
}

const unitNames: Record<string, string> = {
  tablespoon: "tbsp",
  teaspoon: "tsp",
  milliliter: "ml",
  millilitre: "ml",
};
const measureUnits = ["cup", "tbsp", "tsp"];

/** Grams per unit for weights, as the offline parser uses them. */
const gramsPerWeightUnit: Record<string, number> = {
  g: 1,
  gram: 1,
  kg: 1000,
  kilogram: 1000,
  oz: 28.3495,
  ounce: 28.3495,
  lb: 453.592,
  pound: 453.592,
};
const mlPerVolumeUnit: Record<string, number> = {
  ml: 1,
  cup: 236.588,
  tbsp: 14.787,
  tsp: 4.929,
};
const mlPerFluidOunce = 29.5735;

function normalUnit(unit: string | null): string {
  const lower = (unit ?? "").toLowerCase().trim().replace(/\.$/, "");
  if (lower === "lbs") return "lb";
  if (lower in gramsPerWeightUnit || lower in mlPerVolumeUnit) return lower;
  const singular = lower.replace(/s$/, "");
  return unitNames[singular] ?? singular;
}

/** Grams for an amount of a weight unit; null when the unit is not a weight. */
export function weightToGrams(
  amount: number,
  unit: string | null,
): number | null {
  const per = gramsPerWeightUnit[normalUnit(unit)];
  return per === undefined ? null : Math.round(amount * per * 1000) / 1000;
}

/** Grams per ml read from a USDA cup, spoon or fluid-ounce portion; null when the food has none. */
export function densityFor(food: Food): number | null {
  for (const portion of food.portions) {
    const label = portion.label.toLowerCase();
    const quantity = portionQuantity(label);
    const ml = /\bcup\b/.test(label)
      ? mlPerVolumeUnit.cup
      : /\btbsp\b/.test(label)
        ? mlPerVolumeUnit.tbsp
        : /\btsp\b/.test(label)
          ? mlPerVolumeUnit.tsp
          : /\bfl oz\b/.test(label)
            ? mlPerFluidOunce
            : undefined;
    if (ml !== undefined && portion.grams > 0)
      return portion.grams / (quantity * ml);
  }
  return null;
}

/** Picks the portion that fits a unit like "cup" or "piece"; null when the food has none. */
export function portionForUnit(food: Food, unit: string | null): number | null {
  const word = normalUnit(unit);
  const labels = food.portions.map((portion) => portion.label.toLowerCase());
  if (measureUnits.includes(word)) {
    const found = labels.findIndex((label) =>
      new RegExp(`\\b${word}\\b`).test(label),
    );
    return found >= 0 ? found : null;
  }
  // A count such as "2 eggs": the first portion that is not a cup, spoon or weight.
  const found = labels.findIndex(
    (label) => !/\b(cup|tbsp|tsp|oz|lb)\b/.test(label),
  );
  return found >= 0 ? found : null;
}

export function itemGrams(item: DraftItem): number {
  const portion =
    item.food && item.portion !== null
      ? item.food.portions[item.portion]
      : undefined;
  const value = portion
    ? (portion.grams / portionQuantity(portion.label)) * Number(item.countText)
    : Number(item.gramsText);
  return Number.isFinite(value) && value > 0 ? round1(value) : 0;
}

/** Why an item cannot be logged yet, or null. */
export function itemProblem(item: DraftItem): string | null {
  if (!item.food) return "Choose a food";
  const grams = itemGrams(item);
  if (grams <= 0) return "Enter an amount";
  if (grams > maxEntryGrams) return `Keep it under ${maxEntryGrams} g`;
  return nutrientProblem(itemNutrients(item));
}

/** Plain-language reason the stored limits would reject these nutrients, or null. */
export function nutrientProblem(nutrients: Nutrients): string | null {
  if (typeof nutrients.kcal !== "number")
    return "This food has no calorie value";
  try {
    validateNutrients(nutrients);
  } catch (cause) {
    return cause instanceof Error ? cause.message : "Amount is too large";
  }
  return null;
}

export function itemNutrients(item: DraftItem): Nutrients {
  return item.food ? nutrientsFor(item.food, itemGrams(item)) : {};
}

export function draftTotals(items: DraftItem[]): Nutrients {
  return sumNutrients(
    items.map((item) => ({ nutrients: itemNutrients(item) })),
  );
}

export function newDraftItem(food: Food | null, label: string): DraftItem {
  return {
    key: crypto.randomUUID(),
    label,
    food,
    gramsText: "",
    portion: null,
    countText: "1",
  };
}

/** Matches a reading to the best USDA food and works out its starting amount. */
export function draftFromReading(reading: Reading, db: FoodDb): DraftItem {
  const food =
    searchFoods(db, reading.query, 1)[0] ??
    searchFoods(db, reading.name, 1)[0] ??
    null;
  const item = newDraftItem(food, reading.name);
  const amount = reading.amount ?? 1;
  const weight = weightToGrams(amount, reading.unit);
  if (reading.grams !== null && reading.grams > 0) {
    item.gramsText = String(round1(reading.grams));
  } else if (weight !== null) {
    item.gramsText = String(round1(weight));
  } else if (food) {
    const word = normalUnit(reading.unit);
    const ml = mlPerVolumeUnit[word];
    const portion = portionForUnit(food, reading.unit);
    if (portion !== null && measureUnits.includes(word)) {
      item.portion = portion;
      item.countText = String(amount);
    } else if (ml !== undefined) {
      const density = densityFor(food);
      item.gramsText = String(round1(amount * ml * (density ?? 1)));
      if (density === null)
        item.hint = "Estimated at 1 g per ml. Check the grams.";
    } else if (portion !== null) {
      item.portion = portion;
      item.countText = String(amount);
    }
  } else if (mlPerVolumeUnit[normalUnit(reading.unit)] !== undefined) {
    item.gramsText = String(
      round1(amount * mlPerVolumeUnit[normalUnit(reading.unit)]!),
    );
  }
  return item;
}

/** Newest-first entries with repeats of the same food and amount removed. */
export function dedupeRecent(entries: FoodEntry[], limit = 8): FoodEntry[] {
  const seen = new Set<string>();
  const out: FoodEntry[] = [];
  for (const entry of entries) {
    const key = `${entry.source}|${entry.ref}|${entry.name}|${entry.grams}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entry);
    if (out.length === limit) break;
  }
  return out;
}

export type RecipeLog =
  | { grams: number; servings?: number; nutrients: Nutrients }
  | { error: string };

/** What logging a recipe adds: by servings (cooked weight or raw total divided evenly) or by grams of the dish. */
export function recipeLog(
  recipe: Recipe,
  amount: number,
  byServings: boolean,
): RecipeLog {
  const servingG = recipeWeightG(recipe) / recipe.servings;
  const grams = byServings ? amount * servingG : amount;
  if (!(amount > 0) || grams > maxEntryGrams || (byServings && amount > 1000))
    return { error: `Enter an amount above 0 and up to ${maxEntryGrams} g.` };
  const rounded = Math.round(grams * 10) / 10;
  return {
    grams: rounded,
    ...(byServings ? { servings: amount } : {}),
    nutrients: scaleNutrients(recipe.per100g, rounded),
  };
}

/** Entry values for the same amount of food, with the stored snapshot scaled to match. */
export function scaleEntry(entry: FoodEntry, grams: number): FoodEntry {
  const ratio = grams / entry.grams;
  const scaled: FoodEntry = {
    ...entry,
    grams,
    nutrients: scaleNutrients(entry.nutrients, ratio * 100),
  };
  if (entry.servings !== undefined) scaled.servings = entry.servings * ratio;
  return scaled;
}

export function recipeWeightG(recipe: Recipe): number {
  return (
    recipe.cookedWeightG ??
    recipe.ingredients.reduce((sum, item) => sum + item.grams, 0)
  );
}

export function addDays(key: string, days: number): string {
  const [year = 0, month = 1, day = 1] = key.split("-").map(Number);
  return dateKey(new Date(year, month - 1, day + days));
}

export function dayLabel(key: string, today: string): string {
  if (key === today) return "Today";
  if (key === addDays(today, -1)) return "Yesterday";
  if (key === addDays(today, 1)) return "Tomorrow";
  const [year = 0, month = 1, day = 1] = key.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function remainingText(eaten: number, target: number): string {
  const difference = Math.round(target - eaten);
  return difference >= 0 ? `${difference} left` : `${-difference} over`;
}

const cmPerInch = 2.54;
const lbPerKg = 2.20462;
export const feetInchesToCm = (feet: number, inches: number) =>
  Math.round((feet * 12 + inches) * cmPerInch * 10) / 10;
export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const total = Math.round(cm / cmPerInch);
  return { feet: Math.floor(total / 12), inches: total % 12 };
}
export const lbToKg = (lb: number) => Math.round((lb / lbPerKg) * 10) / 10;
export const kgToLb = (kg: number) => Math.round(kg * lbPerKg * 10) / 10;
