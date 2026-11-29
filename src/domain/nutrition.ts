export type NutrientUnit = "kcal" | "g" | "mg" | "ug";

/** The 26 nutrients stored on every food entry. Order is display order. */
export const nutrientInfo = [
  { key: "kcal", name: "Energy", unit: "kcal" },
  { key: "protein_g", name: "Protein", unit: "g" },
  { key: "carbs_g", name: "Carbohydrate", unit: "g" },
  { key: "fat_g", name: "Fat", unit: "g" },
  { key: "fiber_g", name: "Fiber", unit: "g" },
  { key: "sugar_g", name: "Sugars", unit: "g" },
  { key: "sat_fat_g", name: "Saturated fat", unit: "g" },
  { key: "chol_mg", name: "Cholesterol", unit: "mg" },
  { key: "sodium_mg", name: "Sodium", unit: "mg" },
  { key: "potassium_mg", name: "Potassium", unit: "mg" },
  { key: "calcium_mg", name: "Calcium", unit: "mg" },
  { key: "iron_mg", name: "Iron", unit: "mg" },
  { key: "magnesium_mg", name: "Magnesium", unit: "mg" },
  { key: "phosphorus_mg", name: "Phosphorus", unit: "mg" },
  { key: "zinc_mg", name: "Zinc", unit: "mg" },
  { key: "vit_a_rae_ug", name: "Vitamin A (RAE)", unit: "ug" },
  { key: "vit_c_mg", name: "Vitamin C", unit: "mg" },
  { key: "vit_d_ug", name: "Vitamin D", unit: "ug" },
  { key: "vit_e_mg", name: "Vitamin E", unit: "mg" },
  { key: "vit_k_ug", name: "Vitamin K", unit: "ug" },
  { key: "thiamin_mg", name: "Thiamin (B1)", unit: "mg" },
  { key: "riboflavin_mg", name: "Riboflavin (B2)", unit: "mg" },
  { key: "niacin_mg", name: "Niacin (B3)", unit: "mg" },
  { key: "vit_b6_mg", name: "Vitamin B6", unit: "mg" },
  { key: "folate_dfe_ug", name: "Folate (DFE)", unit: "ug" },
  { key: "vit_b12_ug", name: "Vitamin B12", unit: "ug" },
] as const;

export type NutrientKey = (typeof nutrientInfo)[number]["key"];
export const nutrientKeys: NutrientKey[] = nutrientInfo.map((info) => info.key);

/** A missing or null value means "unknown", which is not the same as zero. */
export type Nutrients = Partial<Record<NutrientKey, number | null>>;

export const meals = ["breakfast", "lunch", "dinner", "snack"] as const;
export type Meal = (typeof meals)[number];
export const foodSources = ["usda", "recipe", "quick", "barcode"] as const;
export type FoodSource = (typeof foodSources)[number];

export interface FoodEntry {
  id: string;
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  meal: Meal;
  name: string;
  source: FoodSource;
  /** FDC id, recipe id or barcode; empty for quick adds. */
  ref: string;
  grams: number;
  servings?: number;
  /** Snapshot computed at logging time, so later database changes never rewrite history. */
  nutrients: Nutrients;
  createdAt: number;
}

export interface RecipeIngredient {
  /** FDC id, or the barcode for a scanned product. */
  fdcId: string;
  name: string;
  grams: number;
  /** Per 100 g, kept for scanned products because the bundled food list cannot look them up when the recipe is edited. */
  per100?: Nutrients;
}

/**
 * A saved dish. `per100g` is per 100 g of the finished dish (cooked weight when
 * given, else the raw ingredient total), so logging a portion is the same
 * scaleNutrients call as any food. The ingredient list is for editing only.
 */
export interface Recipe {
  id: string;
  name: string;
  ingredients: RecipeIngredient[];
  cookedWeightG?: number;
  servings: number;
  per100g: Nutrients;
  updatedAt: number;
}

export const maxIngredients = 40;
const maxEntryGrams = 5000;
const maxRecipeWeightG = maxIngredients * maxEntryGrams;

// Per-entry sanity bounds by unit. firestore.rules uses the same numbers.
const maxByUnit: Record<NutrientUnit, number> = {
  kcal: 10_000,
  g: 2_000,
  mg: 100_000,
  ug: 1_000_000,
};

export function nutrientMax(key: NutrientKey): number {
  const info = nutrientInfo.find((item) => item.key === key)!;
  return maxByUnit[info.unit];
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Known keys only, sorted, rounded to 3 decimals. Recovery receipts compare with
 * JSON.stringify, so the map must read back in the key order it was written in;
 * writing it sorted makes that hold whether the server sorts map keys or not.
 */
export function cleanNutrients(input: Nutrients): Nutrients {
  const out: Nutrients = {};
  for (const key of [...nutrientKeys].sort()) {
    const value = input[key];
    if (value === undefined) continue;
    out[key] = value === null ? null : round3(value);
  }
  return out;
}

function multiply(nutrients: Nutrients, factor: number): Nutrients {
  const out: Nutrients = {};
  for (const key of nutrientKeys) {
    const value = nutrients[key];
    if (value !== undefined) out[key] = value === null ? null : value * factor;
  }
  return out;
}

/** Nutrients for a portion of a food described per 100 g. */
export function scaleNutrients(per100: Nutrients, grams: number): Nutrients {
  return multiply(per100, grams / 100);
}

/**
 * Adds known values. A nutrient is null when rows exist but none report it, so a
 * quick-add with only calories does not turn the day's iron into a false zero.
 * With some rows unknown the sum is a lower bound. No rows gives zeros.
 */
export function sumNutrients(rows: { nutrients: Nutrients }[]): Nutrients {
  const out: Nutrients = {};
  for (const key of nutrientKeys) {
    const known = rows
      .map((row) => row.nutrients[key])
      .filter((value): value is number => typeof value === "number");
    out[key] =
      known.length || !rows.length ? known.reduce((a, b) => a + b, 0) : null;
  }
  return out;
}

export interface RecipeNutrition {
  total: Nutrients;
  /** Cooked weight when given, else the raw ingredient weight. */
  totalWeightG: number;
  servingG: number;
  perServing: Nutrients;
  per100g: Nutrients;
}

/** `per100` is each ingredient's own per-100 g values, looked up by the caller. */
export function recipeNutrients(
  ingredients: { per100: Nutrients; grams: number }[],
  servings: number,
  cookedWeightG?: number,
): RecipeNutrition {
  const rawWeight = ingredients.reduce((sum, item) => sum + item.grams, 0);
  const totalWeightG = cookedWeightG ?? rawWeight;
  if (!(totalWeightG > 0)) throw new Error("A recipe needs a weight above 0.");
  if (!Number.isInteger(servings) || servings < 1 || servings > 50)
    throw new Error("Servings must be a whole number from 1 to 50.");
  const scaled = ingredients.map((item) => ({
    nutrients: scaleNutrients(item.per100, item.grams),
  }));
  const total = sumNutrients(scaled);
  // A dish total with one ingredient missing a nutrient would pass for complete, so it is unknown instead.
  for (const key of nutrientKeys)
    if (scaled.some((row) => typeof row.nutrients[key] !== "number"))
      total[key] = null;
  return {
    total,
    totalWeightG,
    servingG: totalWeightG / servings,
    perServing: multiply(total, 1 / servings),
    per100g: multiply(total, 100 / totalWeightG),
  };
}

/** Local calendar day of `now` as YYYY-MM-DD. */
export function dateKey(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function isDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^[12]\d{3}-\d{2}-\d{2}$/.test(value))
    return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(year, month - 1, day);
  return dateKey(parsed) === value;
}

function fail(message: string): never {
  throw new Error(message);
}

function validText(value: unknown, max: number): boolean {
  return (
    typeof value === "string" && value.trim() !== "" && value.length <= max
  );
}

function validTime(value: unknown): boolean {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

/** Throws on the first problem, using the same limits as firestore.rules. */
export function validateNutrients(nutrients: Nutrients): void {
  const known: string[] = nutrientKeys;
  for (const [key, value] of Object.entries(nutrients)) {
    if (!known.includes(key)) fail(`Unknown nutrient "${key}".`);
    if (value === null) continue;
    const max = nutrientMax(key as NutrientKey);
    if (typeof value !== "number" || !(value >= 0 && value <= max))
      fail(`${key} must be between 0 and ${max}.`);
  }
  if (typeof nutrients.kcal !== "number") fail("Calories are required.");
}

export function validateEntry(entry: FoodEntry): void {
  if (!validText(entry.id, 128)) fail("An entry needs an id.");
  if (!isDateKey(entry.date)) fail("Date must be a real day, YYYY-MM-DD.");
  if (!(meals as readonly string[]).includes(entry.meal))
    fail("Choose breakfast, lunch, dinner or snack.");
  if (!validText(entry.name, 160)) fail("Name must be 1–160 characters.");
  if (!(foodSources as readonly string[]).includes(entry.source))
    fail("Unknown food source.");
  if (typeof entry.ref !== "string" || entry.ref.length > 64)
    fail("Reference must be at most 64 characters.");
  if (
    typeof entry.grams !== "number" ||
    !(entry.grams >= 0 && entry.grams <= maxEntryGrams)
  )
    fail(`Amount must be 0–${maxEntryGrams} g.`);
  if (
    entry.servings !== undefined &&
    !(
      typeof entry.servings === "number" &&
      entry.servings > 0 &&
      entry.servings <= 1000
    )
  )
    fail("Servings must be above 0 and at most 1000.");
  validateNutrients(entry.nutrients);
  if (!validTime(entry.createdAt)) fail("Entry time is invalid.");
}

export function validateRecipe(recipe: Recipe): void {
  if (!validText(recipe.id, 128)) fail("A recipe needs an id.");
  if (!validText(recipe.name, 160)) fail("Name must be 1–160 characters.");
  if (
    !Array.isArray(recipe.ingredients) ||
    !recipe.ingredients.length ||
    recipe.ingredients.length > maxIngredients
  )
    fail(`Use 1–${maxIngredients} ingredients.`);
  // firestore.rules cannot loop over a list, so this is the only per-item check.
  for (const item of recipe.ingredients) {
    if (!validText(item.fdcId, 64)) fail("An ingredient is missing its id.");
    if (!validText(item.name, 160))
      fail("Ingredient names are 1–160 characters.");
    if (
      typeof item.grams !== "number" ||
      !(item.grams > 0 && item.grams <= maxEntryGrams)
    )
      fail(`Ingredient amounts are above 0 and at most ${maxEntryGrams} g.`);
    if (item.per100 !== undefined) validateNutrients(item.per100);
  }
  if (
    recipe.cookedWeightG !== undefined &&
    !(recipe.cookedWeightG > 0 && recipe.cookedWeightG <= maxRecipeWeightG)
  )
    fail(`Cooked weight must be above 0 and at most ${maxRecipeWeightG} g.`);
  if (
    !Number.isInteger(recipe.servings) ||
    recipe.servings < 1 ||
    recipe.servings > 50
  )
    fail("Servings must be a whole number from 1 to 50.");
  validateNutrients(recipe.per100g);
  if (!validTime(recipe.updatedAt)) fail("Recipe time is invalid.");
}
