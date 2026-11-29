import { describe, expect, it } from "vitest";
import type { Food, FoodDb } from "../src/domain/foodDb";
import {
  addDays,
  cmToFeetInches,
  dayLabel,
  dedupeRecent,
  draftFromReading,
  draftTotals,
  feetInchesToCm,
  itemGrams,
  itemProblem,
  kgToLb,
  lbToKg,
  newDraftItem,
  portionForUnit,
  recipeLog,
  remainingText,
  weightToGrams,
  scaleEntry,
} from "../src/domain/foodLog";
import {
  recipeNutrients,
  type FoodEntry,
  type Recipe,
} from "../src/domain/nutrition";

function values(kcal: number, protein: number): (number | null)[] {
  const row: (number | null)[] = new Array(26).fill(null);
  row[0] = kcal;
  row[1] = protein;
  return row;
}

const rice: Food = {
  id: 1,
  name: "Rice, white, cooked",
  category: "Cereal",
  n: values(130, 2.7),
  portions: [
    { label: "1 cup", grams: 158 },
    { label: "0.5 cup", grams: 79 },
  ],
};
const egg: Food = {
  id: 2,
  name: "Egg, whole, raw",
  category: "Dairy and Egg Products",
  n: values(143, 12.6),
  portions: [
    { label: "1 large", grams: 50 },
    { label: "1 tbsp", grams: 15 },
  ],
};
const db = {
  foods: [rice, egg],
  nutrients: [],
  source: {},
  version: 1,
} as unknown as FoodDb;

describe("portions", () => {
  it("matches volume units by word and counts to the first non-volume portion", () => {
    expect(portionForUnit(rice, "cups")).toBe(0);
    expect(portionForUnit(egg, "tablespoon")).toBe(1);
    expect(portionForUnit(egg, null)).toBe(0);
    expect(portionForUnit(egg, "cup")).toBeNull();
  });

  it("divides a portion's grams by the quantity in its label", () => {
    const item = { ...newDraftItem(rice, "rice"), portion: 1, countText: "2" };
    expect(itemGrams(item)).toBe(316);
  });
});

describe("draft items", () => {
  it("uses stated grams and ignores units", () => {
    const item = draftFromReading(
      { name: "rice", query: "rice", grams: 150, amount: 150, unit: "g" },
      db,
    );
    expect(item.food?.id).toBe(1);
    expect(itemGrams(item)).toBe(150);
  });

  it("turns '2 eggs' into a count of the first portion", () => {
    const item = draftFromReading(
      { name: "egg", query: "egg", grams: null, amount: 2, unit: null },
      db,
    );
    expect(itemGrams(item)).toBe(100);
  });

  it("flags a missing food and a missing amount", () => {
    const none = draftFromReading(
      { name: "zzz", query: "zzz", grams: 10, amount: 10, unit: "g" },
      db,
    );
    expect(itemProblem(none)).toBe("Choose a food");
    expect(itemProblem(newDraftItem(rice, "rice"))).toBe("Enter an amount");
    expect(
      itemProblem({ ...newDraftItem(rice, "rice"), gramsText: "6000" }),
    ).toMatch(/under 5000/);
  });

  it("sums the nutrients of ready items and ignores unmatched ones", () => {
    const a = { ...newDraftItem(rice, "rice"), gramsText: "200" };
    const b = { ...newDraftItem(egg, "egg"), gramsText: "100" };
    const totals = draftTotals([a, b, newDraftItem(null, "?")]);
    expect(totals.kcal).toBeCloseTo(260 + 143);
    expect(totals.protein_g).toBeCloseTo(5.4 + 12.6);
    // No item reports fibre, so it stays unknown rather than 0.
    expect(totals.fiber_g).toBeNull();
  });
});

describe("entries and days", () => {
  const entry: FoodEntry = {
    id: "a",
    date: "2026-03-01",
    meal: "lunch",
    name: "Rice",
    source: "usda",
    ref: "1",
    grams: 100,
    nutrients: { kcal: 130, protein_g: null },
    createdAt: 1,
  };

  it("scales the stored snapshot to a new amount and keeps unknowns", () => {
    const bigger = scaleEntry({ ...entry, servings: 1 }, 250);
    expect(bigger.nutrients.kcal).toBeCloseTo(325);
    expect(bigger.nutrients.protein_g).toBeNull();
    expect(bigger.servings).toBeCloseTo(2.5);
    expect(entry.nutrients.kcal).toBe(130);
  });

  it("moves across month ends and labels near days", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(dayLabel("2026-03-01", "2026-03-01")).toBe("Today");
    expect(dayLabel("2026-02-28", "2026-03-01")).toBe("Yesterday");
  });

  it("words the ring as left or over", () => {
    expect(remainingText(1500, 2000)).toBe("500 left");
    expect(remainingText(2100.4, 2000)).toBe("100 over");
  });
});

describe("unit conversion", () => {
  it("converts height and weight both ways", () => {
    expect(feetInchesToCm(5, 5)).toBe(165.1);
    expect(cmToFeetInches(165)).toEqual({ feet: 5, inches: 5 });
    expect(lbToKg(132.3)).toBe(60);
    expect(kgToLb(60)).toBe(132.3);
  });
});

describe("weights and volumes", () => {
  const read = (unit: string | null, amount: number, food = rice) =>
    draftFromReading(
      { name: "x", query: food.name, grams: null, amount, unit },
      { ...db, foods: [food] },
    );

  it("turns weight units into grams, not counts", () => {
    expect(weightToGrams(2, "oz")).toBe(56.699);
    expect(weightToGrams(1, "lbs")).toBe(453.592);
    expect(weightToGrams(1.5, "kg")).toBe(1500);
    expect(weightToGrams(3, "cups")).toBeNull();
    expect(itemGrams(read("oz", 4))).toBe(113.4);
    expect(itemGrams(read("pounds", 1, egg))).toBe(453.6);
    expect(read("lb", 1, egg).portion).toBeNull();
  });

  it("uses the food's own cup portion and converts other volumes through its density", () => {
    expect(itemGrams(read("cup", 1))).toBe(158);
    // 158 g per 236.588 ml, so 100 ml is about 66.8 g.
    const ml = read("ml", 100);
    expect(itemGrams(ml)).toBeCloseTo(66.8, 1);
    expect(ml.hint).toBeUndefined();
    // Rice has no spoon portion, so a tablespoon comes from the cup density.
    expect(itemGrams(read("tbsp", 1))).toBeCloseTo(9.9, 1);
  });

  it("falls back to 1 g per ml with a hint when the food has no volume portion", () => {
    const flour: Food = {
      ...rice,
      portions: [{ label: "1 large", grams: 50 }],
    };
    const item = read("ml", 250, flour);
    expect(itemGrams(item)).toBe(250);
    expect(item.hint).toMatch(/1 g per ml/);
  });
});

describe("limits", () => {
  it("blocks a food with no calories and values above the stored limits", () => {
    const noKcal: Food = {
      ...rice,
      n: values(0, 1).map((v, i) => (i === 0 ? null : v)),
    };
    expect(
      itemProblem({ ...newDraftItem(noKcal, "x"), gramsText: "100" }),
    ).toMatch(/calorie/);
    const dense: Food = { ...rice, n: values(900, 90) };
    // 5000 g at 900 kcal per 100 g is 45000 kcal, over the 10000 limit.
    expect(
      itemProblem({ ...newDraftItem(dense, "x"), gramsText: "5000" }),
    ).toMatch(/kcal/);
    expect(
      itemProblem({ ...newDraftItem(dense, "x"), gramsText: "100" }),
    ).toBeNull();
  });
});

describe("recipes and recent", () => {
  function recipe(cookedWeightG?: number): Recipe {
    const total = recipeNutrients(
      [{ per100: { kcal: 100, protein_g: 10 }, grams: 400 }],
      4,
      cookedWeightG,
    );
    return {
      id: "r",
      name: "Stew",
      ingredients: [{ fdcId: "1", name: "Beef", grams: 400 }],
      ...(cookedWeightG ? { cookedWeightG } : {}),
      servings: 4,
      per100g: total.per100g,
      updatedAt: 1,
    };
  }

  it("logs a serving as an equal share of the raw total", () => {
    const log = recipeLog(recipe(), 1, true);
    expect(log).toMatchObject({ grams: 100, servings: 1 });
    expect("nutrients" in log && log.nutrients.kcal).toBeCloseTo(100);
  });

  it("logs a serving as a share of the cooked weight, and grams of the dish by weight", () => {
    const cooked = recipe(320);
    const serving = recipeLog(cooked, 1, true);
    expect(serving).toMatchObject({ grams: 80 });
    // 400 kcal over 320 g, so 80 g carries 100 kcal either way.
    expect("nutrients" in serving && serving.nutrients.kcal).toBeCloseTo(100);
    const byWeight = recipeLog(cooked, 160, false);
    expect("servings" in byWeight).toBe(false);
    expect("nutrients" in byWeight && byWeight.nutrients.kcal).toBeCloseTo(200);
  });

  it("rejects an amount that is zero or too large", () => {
    expect(recipeLog(recipe(), 0, true)).toHaveProperty("error");
    expect(recipeLog(recipe(), 60, true)).toHaveProperty("error");
  });

  it("marks a dish nutrient unknown when an ingredient does not report it", () => {
    const result = recipeNutrients(
      [
        { per100: { kcal: 100, iron_mg: 1 }, grams: 100 },
        { per100: { kcal: 50, iron_mg: null }, grams: 100 },
      ],
      1,
    );
    expect(result.total.kcal).toBe(150);
    expect(result.per100g.iron_mg).toBeNull();
  });

  it("keeps the newest of repeated foods and caps the list", () => {
    const entry = (id: string, name: string, grams: number): FoodEntry => ({
      id,
      date: "2026-03-01",
      meal: "lunch",
      name,
      source: "usda",
      ref: name,
      grams,
      nutrients: { kcal: 1 },
      createdAt: 1,
    });
    const list = [
      entry("1", "Rice", 150),
      entry("2", "Egg", 50),
      entry("3", "Rice", 150),
      entry("4", "Rice", 200),
    ];
    expect(dedupeRecent(list).map((e) => e.id)).toEqual(["1", "2", "4"]);
    expect(dedupeRecent(list, 2).map((e) => e.id)).toEqual(["1", "2"]);
  });
});
