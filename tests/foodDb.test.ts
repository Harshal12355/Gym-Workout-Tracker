import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import {
  NUTRIENT_KEYS,
  nutrientsFor,
  searchFoods,
  type Food,
  type FoodDb,
} from "../src/domain/foodDb";

let db: FoodDb;
beforeAll(() => {
  db = JSON.parse(
    readFileSync("public/food/usda-sr-legacy.v1.json", "utf8"),
  ) as FoodDb;
});

function byName(name: string): Food {
  const food = db.foods.find((f) => f.name === name);
  if (!food) throw new Error(`Missing ${name}`);
  return food;
}

const CHICKEN =
  "Chicken, broilers or fryers, breast, meat only, cooked, roasted";
const RICE = "Rice, white, long-grain, regular, enriched, cooked";
const OIL = "Oil, olive, salad or cooking";

describe("dataset", () => {
  it("has the documented shape and source", () => {
    expect(db.version).toBe(1);
    expect(db.source.license).toBe("CC0 1.0 / public domain");
    expect(db.source.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(db.nutrients.map((n) => n.key)).toEqual([...NUTRIENT_KEYS]);
    expect(db.foods.length).toBeGreaterThan(7000);
    for (const food of db.foods)
      expect(food.n).toHaveLength(NUTRIENT_KEYS.length);
  });
  it("has unique ids", () => {
    expect(new Set(db.foods.map((f) => f.id)).size).toBe(db.foods.length);
  });
  it("maps the macro nutrients correctly", () => {
    const chicken = nutrientsFor(byName(CHICKEN), 100);
    expect(chicken.kcal).toBeCloseTo(165, -1);
    expect(chicken.protein_g).toBeCloseTo(31, 0);
    expect(nutrientsFor(byName(RICE), 100).kcal).toBeCloseTo(130, -1);
    expect(nutrientsFor(byName(OIL), 100).kcal).toBeCloseTo(884, -1);
  });
});

describe("searchFoods", () => {
  it("finds cooked chicken breast", () => {
    expect(
      searchFoods(db, "chicken breast cooked", 5).map((f) => f.name),
    ).toContain(CHICKEN);
  });
  it("finds cooked white rice", () => {
    expect(
      searchFoods(db, "cooked white rice", 10).map((f) => f.name),
    ).toContain(RICE);
  });
  it("finds olive oil", () => {
    expect(searchFoods(db, "olive oil", 1)[0]?.name).toBe(OIL);
  });
  it("is case-insensitive and respects the limit", () => {
    expect(searchFoods(db, "OLIVE OIL", 2)).toHaveLength(2);
  });
  it("returns nothing for blank or unmatched queries", () => {
    expect(searchFoods(db, "  ", 5)).toEqual([]);
    expect(searchFoods(db, "zzzxqj", 5)).toEqual([]);
  });
});

/** Typed ingredient to the exact USDA name a person means. */
const TOP_HITS: [string, string][] = [
  [
    "chicken breast",
    "Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw",
  ],
  ["chicken breast cooked", CHICKEN],
  ["cooked chicken breast", CHICKEN],
  ["roasted chicken breast", CHICKEN],
  ["chicken broilers fryers breast meat only cooked roasted", CHICKEN],
  [
    "chicken breast with skin",
    "Chicken, broilers or fryers, breast, meat and skin, raw",
  ],
  [
    "chicken thigh",
    "Chicken, broilers or fryers, dark meat, thigh, meat only, raw",
  ],
  ["cooked rice", RICE],
  ["rice", "Rice, white, long-grain, regular, raw, enriched"],
  [
    "cooked brown rice",
    "Rice, brown, long-grain, cooked (Includes foods for USDA's Food Distribution Program)",
  ],
  [
    "brown rice",
    "Rice, brown, long-grain, raw (Includes foods for USDA's Food Distribution Program)",
  ],
  ["oats", "Oats (Includes foods for USDA's Food Distribution Program)"],
  ["oatmeal", "Oats (Includes foods for USDA's Food Distribution Program)"],
  ["egg", "Egg, whole, raw, fresh"],
  ["eggs", "Egg, whole, raw, fresh"],
  ["egg white", "Egg, white, raw, fresh"],
  ["hard boiled egg", "Egg, whole, cooked, hard-boiled"],
  ["scrambled eggs", "Egg, whole, cooked, scrambled"],
  ["milk", "Milk, whole, 3.25% milkfat, with added vitamin D"],
  ["whole milk", "Milk, whole, 3.25% milkfat, with added vitamin D"],
  [
    "skim milk",
    "Milk, nonfat, fluid, with added vitamin A and vitamin D (fat free or skim)",
  ],
  [
    "2% milk",
    "Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D",
  ],
  [
    "greek yogurt",
    "Yogurt, Greek, plain, nonfat (Includes foods for USDA's Food Distribution Program)",
  ],
  ["olive oil", OIL],
  ["banana", "Bananas, raw"],
  [
    "apple",
    "Apples, raw, with skin (Includes foods for USDA's Food Distribution Program)",
  ],
  ["broccoli", "Broccoli, raw"],
  ["cooked broccoli", "Broccoli, cooked, boiled, drained, without salt"],
  ["spinach", "Spinach, raw"],
  ["salmon", "Fish, salmon, Atlantic, farmed, raw"],
  ["cooked salmon", "Fish, salmon, Atlantic, farmed, cooked, dry heat"],
  ["ground beef 90/10", "Beef, ground, 90% lean meat / 10% fat, raw"],
  [
    "ground beef 85/15 cooked",
    "Beef, ground, 85% lean meat / 15% fat, patty, cooked, broiled",
  ],
  [
    "ground beef",
    "Beef, ground, 85% lean meat / 15% fat, raw (Includes foods for USDA's Food Distribution Program)",
  ],
  ["cooked ground turkey", "Turkey, Ground, cooked"],
  [
    "sweet potato",
    "Sweet potato, raw, unprepared (Includes foods for USDA's Food Distribution Program)",
  ],
  ["cooked sweet potato", "Sweet potato, cooked, boiled, without skin"],
  ["potato", "Potatoes, flesh and skin, raw"],
  [
    "peanut butter",
    "Peanut Butter, smooth (Includes foods for USDA's Food Distribution Program)",
  ],
  ["whey protein", "Beverages, Whey protein powder isolate"],
  ["almonds", "Nuts, almonds"],
  ["avocado", "Avocados, raw, California"],
  ["lentils", "Lentils, raw"],
  ["black beans", "Beans, black, mature seeds, raw"],
  ["honey", "Honey"],
  ["bacon", "Pork, cured, bacon, unprepared"],
  ["cottage cheese", "Cheese, cottage, creamed, large or small curd"],
  [
    "cooked oats",
    "Cereals, oats, regular and quick, unenriched, cooked with water (includes boiling and microwaving), without salt",
  ],
  [
    "oatmeal cooked",
    "Cereals, oats, regular and quick, unenriched, cooked with water (includes boiling and microwaving), without salt",
  ],
  ["cooked spaghetti", "Pasta, cooked, enriched, without added salt"],
  ["cooked pasta", "Pasta, cooked, enriched, without added salt"],
  ["pork loin", "Pork, fresh, loin, whole, separable lean and fat, raw"],
  [
    "cooked pork loin",
    "Pork, fresh, loin, whole, separable lean and fat, cooked, broiled",
  ],
  ["mozzarella", "Cheese, mozzarella, whole milk"],
  ["whey", "Beverages, Whey protein powder isolate"],
  ["canned tuna", "Fish, tuna, white, canned in oil, drained solids"],
];

describe("searchFoods ranking", () => {
  it.each(TOP_HITS)("puts the plain food first for %s", (query, expected) => {
    expect(searchFoods(db, query, 1)[0]?.name).toBe(expected);
  });
  it("keeps breaded, wild and prepared variants below the plain food", () => {
    const chicken = searchFoods(db, "chicken breast", 25).map((f) => f.name);
    expect(chicken[0]).not.toMatch(/breaded|tenders/i);
    const rice = searchFoods(db, "cooked rice", 1)[0];
    expect(rice?.name).not.toMatch(/wild/i);
  });
  it("returns nothing sensible for foods the database lacks", () => {
    expect(searchFoods(db, "zzzxqj", 5)).toEqual([]);
    expect(searchFoods(db, "chicken zzzxqj", 5)).toEqual([]);
    expect(searchFoods(db, "cooked", 5)).toEqual([]);
    expect(searchFoods(db, "creatine monohydrate", 5)).toEqual([]);
  });
  it("answers in well under 20 ms per query on the full database", () => {
    const queries = TOP_HITS.map(([query]) => query);
    const start = performance.now();
    for (const query of queries) searchFoods(db, query, 25);
    expect((performance.now() - start) / queries.length).toBeLessThan(20);
  });
});

describe("nutrientsFor", () => {
  it("scales per-100 g values", () => {
    const food = byName(OIL);
    expect(nutrientsFor(food, 10).kcal).toBeCloseTo(88.4, 1);
    expect(nutrientsFor(food, 0).kcal).toBe(0);
  });
  it("keeps missing values null", () => {
    const food: Food = {
      id: 1,
      name: "x",
      category: "",
      n: NUTRIENT_KEYS.map(() => null),
      portions: [],
    };
    expect(nutrientsFor(food, 50).kcal).toBeNull();
  });
});
