import { describe, expect, it } from "vitest";
import {
  cleanNutrients,
  dateKey,
  isDateKey,
  nutrientKeys,
  recipeNutrients,
  scaleNutrients,
  sumNutrients,
  validateEntry,
  validateRecipe,
  type FoodEntry,
  type Recipe,
} from "../src/domain/nutrition";

const entry: FoodEntry = {
  id: "e1",
  date: "2026-03-05",
  meal: "lunch",
  name: "Oats",
  source: "usda",
  ref: "173904",
  grams: 40,
  nutrients: { kcal: 150, protein_g: 5, iron_mg: null },
  createdAt: 1000,
};
const recipe: Recipe = {
  id: "r1",
  name: "Stew",
  ingredients: [{ fdcId: "1", name: "Beef", grams: 300 }],
  servings: 4,
  per100g: { kcal: 120 },
  updatedAt: 1000,
};

describe("nutrient keys", () => {
  it("lists the 26 stored nutrients once each", () => {
    expect(nutrientKeys).toHaveLength(26);
    expect(new Set(nutrientKeys).size).toBe(26);
  });
});

describe("scaleNutrients", () => {
  it("scales per-100 g values to a portion and keeps unknowns unknown", () => {
    // 250 g of a food with 200 kcal and 10 g protein per 100 g: 500 kcal, 25 g.
    expect(
      scaleNutrients({ kcal: 200, protein_g: 10, iron_mg: null }, 250),
    ).toEqual({ kcal: 500, protein_g: 25, iron_mg: null });
  });
  it("leaves out nutrients the food does not list", () => {
    expect(scaleNutrients({ kcal: 100 }, 50)).toEqual({ kcal: 50 });
  });
});

describe("sumNutrients", () => {
  it("adds known values", () => {
    const total = sumNutrients([
      { nutrients: { kcal: 100, protein_g: 5 } },
      { nutrients: { kcal: 250.5, protein_g: 7 } },
    ]);
    expect(total.kcal).toBeCloseTo(350.5);
    expect(total.protein_g).toBe(12);
  });
  it("is null when no row reports a nutrient and a lower bound when some do", () => {
    const total = sumNutrients([
      { nutrients: { kcal: 100, iron_mg: 2 } },
      { nutrients: { kcal: 50, iron_mg: null } },
      { nutrients: { kcal: 10 } },
    ]);
    expect(total.iron_mg).toBe(2);
    expect(total.zinc_mg).toBeNull();
  });
  it("gives zeros for an empty day", () => {
    const total = sumNutrients([]);
    expect(nutrientKeys.every((key) => total[key] === 0)).toBe(true);
  });
});

describe("recipeNutrients", () => {
  // 300 g beef at 250 kcal/100 g = 750; 200 g rice at 130 kcal/100 g = 260; raw total 1010 kcal.
  const ingredients = [
    { per100: { kcal: 250, protein_g: 20 }, grams: 300 },
    { per100: { kcal: 130, protein_g: 2.5 }, grams: 200 },
  ];
  it("uses raw weight when no cooked weight is given", () => {
    const result = recipeNutrients(ingredients, 5);
    expect(result.total.kcal).toBe(1010);
    expect(result.totalWeightG).toBe(500);
    expect(result.servingG).toBe(100);
    expect(result.perServing.kcal).toBe(202); // 1010 / 5
    expect(result.per100g.kcal).toBe(202); // 1010 / 500 * 100
  });
  it("uses cooked weight: 500 g raw cooks down to 400 g, a 100 g portion is a quarter", () => {
    const result = recipeNutrients(ingredients, 4, 400);
    expect(result.totalWeightG).toBe(400);
    expect(result.per100g.kcal).toBeCloseTo(252.5); // 1010 / 400 * 100
    expect(scaleNutrients(result.per100g, 100).kcal).toBeCloseTo(252.5);
    expect(result.perServing.kcal).toBeCloseTo(252.5); // 1010 / 4, and servingG is 100
    expect(result.servingG).toBe(100);
    // Protein: 300 g * 20% + 200 g * 2.5% = 60 + 5 = 65 g.
    expect(result.total.protein_g).toBe(65);
  });
  it("rejects a zero weight and bad servings", () => {
    expect(() => recipeNutrients([], 2)).toThrow("weight");
    expect(() => recipeNutrients(ingredients, 0)).toThrow("Servings");
    expect(() => recipeNutrients(ingredients, 1.5)).toThrow("Servings");
    expect(() => recipeNutrients(ingredients, 51)).toThrow("Servings");
  });
});

describe("cleanNutrients", () => {
  it("sorts keys, rounds to 3 decimals, keeps null and drops unknown keys", () => {
    const cleaned = cleanNutrients({
      zinc_mg: 1.23456,
      kcal: 10,
      iron_mg: null,
      bogus: 5,
    } as never);
    expect(Object.keys(cleaned)).toEqual(["iron_mg", "kcal", "zinc_mg"]);
    expect(cleaned).toEqual({ iron_mg: null, kcal: 10, zinc_mg: 1.235 });
  });
});

describe("dates", () => {
  it("formats the local day", () => {
    expect(dateKey(new Date(2026, 0, 9))).toBe("2026-01-09");
  });
  it("accepts real days only", () => {
    expect(isDateKey("2024-02-29")).toBe(true);
    expect(isDateKey("2026-02-29")).toBe(false);
    expect(isDateKey("2026-13-01")).toBe(false);
    expect(isDateKey("26-1-1")).toBe(false);
    expect(isDateKey(20260101)).toBe(false);
  });
});

describe("validateEntry", () => {
  it("accepts a valid entry, with and without servings", () => {
    expect(() => validateEntry(entry)).not.toThrow();
    expect(() => validateEntry({ ...entry, servings: 1.5 })).not.toThrow();
  });
  it.each([
    ["a blank name", { name: "  " }],
    ["a name over 160 characters", { name: "x".repeat(161) }],
    ["an impossible date", { date: "2026-02-30" }],
    ["an unknown meal", { meal: "brunch" }],
    ["an unknown source", { source: "web" }],
    ["a reference over 64 characters", { ref: "x".repeat(65) }],
    ["negative grams", { grams: -1 }],
    ["grams over 5000", { grams: 5001 }],
    ["zero servings", { servings: 0 }],
    ["a missing calorie value", { nutrients: { protein_g: 1 } }],
    ["more than 10000 kcal", { nutrients: { kcal: 10001 } }],
    ["a negative nutrient", { nutrients: { kcal: 1, zinc_mg: -1 } }],
    ["an unknown nutrient", { nutrients: { kcal: 1, bogus: 1 } }],
    ["NaN", { nutrients: { kcal: Number.NaN } }],
  ])("rejects %s", (_name, change) => {
    expect(() => validateEntry({ ...entry, ...change } as FoodEntry)).toThrow();
  });
  it("accepts exactly 5000 g and 0 g", () => {
    expect(() => validateEntry({ ...entry, grams: 5000 })).not.toThrow();
    expect(() => validateEntry({ ...entry, grams: 0 })).not.toThrow();
  });
});

describe("validateRecipe", () => {
  it("accepts a valid recipe", () => {
    expect(() => validateRecipe(recipe)).not.toThrow();
    expect(() =>
      validateRecipe({ ...recipe, cookedWeightG: 400 }),
    ).not.toThrow();
  });
  it("keeps a scanned ingredient's own nutrients and validates them", () => {
    const scanned = (per100: Recipe["ingredients"][number]["per100"]) => ({
      ...recipe,
      ingredients: [{ fdcId: "5000159484695", name: "Bar", grams: 40, per100 }],
    });
    expect(() => validateRecipe(scanned({ kcal: 400 }))).not.toThrow();
    expect(() => validateRecipe(scanned({ kcal: -1 }))).toThrow();
    expect(() => validateRecipe(scanned({ protein_g: 5 }))).toThrow();
  });
  it("allows 40 ingredients and rejects 41 or none", () => {
    const many = (count: number) =>
      Array.from({ length: count }, (_, id) => ({
        fdcId: String(id),
        name: "x",
        grams: 1,
      }));
    expect(() =>
      validateRecipe({ ...recipe, ingredients: many(40) }),
    ).not.toThrow();
    expect(() =>
      validateRecipe({ ...recipe, ingredients: many(41) }),
    ).toThrow();
    expect(() => validateRecipe({ ...recipe, ingredients: [] })).toThrow();
  });
  it.each([
    [
      "an ingredient of 0 g",
      { ingredients: [{ fdcId: "1", name: "a", grams: 0 }] },
    ],
    [
      "an ingredient without an id",
      { ingredients: [{ fdcId: "", name: "a", grams: 5 }] },
    ],
    ["servings of 0", { servings: 0 }],
    ["fractional servings", { servings: 1.5 }],
    ["51 servings", { servings: 51 }],
    ["a zero cooked weight", { cookedWeightG: 0 }],
    ["a blank name", { name: "" }],
  ])("rejects %s", (_name, change) => {
    expect(() => validateRecipe({ ...recipe, ...change })).toThrow();
  });
});
