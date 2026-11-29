export interface FoodNutrientInfo {
  key: string;
  name: string;
  unit: string;
}

export interface FoodPortion {
  label: string;
  grams: number;
}

export interface Food {
  id: number;
  name: string;
  category: string;
  /** Values per 100 g in the order of FoodDb.nutrients; null when USDA has no value. */
  n: (number | null)[];
  portions: FoodPortion[];
}

export interface FoodDb {
  version: number;
  source: {
    name: string;
    url: string;
    release: string;
    license: string;
    sha256: string;
  };
  nutrients: FoodNutrientInfo[];
  foods: Food[];
}

/** Order of Food.n; the build tool writes the same list into the dataset. */
export const NUTRIENT_KEYS = [
  "kcal",
  "protein_g",
  "carbs_g",
  "fat_g",
  "fiber_g",
  "sugar_g",
  "sat_fat_g",
  "chol_mg",
  "sodium_mg",
  "potassium_mg",
  "calcium_mg",
  "iron_mg",
  "magnesium_mg",
  "phosphorus_mg",
  "zinc_mg",
  "vit_a_rae_ug",
  "vit_c_mg",
  "vit_d_ug",
  "vit_e_mg",
  "vit_k_ug",
  "thiamin_mg",
  "riboflavin_mg",
  "niacin_mg",
  "vit_b6_mg",
  "folate_dfe_ug",
  "vit_b12_ug",
] as const;

export type NutrientValues = Record<string, number | null>;

export const FOOD_DB_URL = "/food/usda-sr-legacy.v1.json";

let loading: Promise<FoodDb> | undefined;

/** Fetches the bundled dataset once; a failed load can be retried. */
export function loadFoodDb(): Promise<FoodDb> {
  loading ??= fetch(FOOD_DB_URL)
    .then((response) => {
      if (!response.ok)
        throw new Error(`Food database failed to load: ${response.status}`);
      return response.json() as Promise<FoodDb>;
    })
    .catch((error: unknown) => {
      loading = undefined;
      throw error;
    });
  return loading;
}

function words(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

/** Collapses simple plurals so "oats" matches "oat" and "potatoes" matches "potato". */
function stem(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && word.endsWith("oes")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !/(ss|us)$/.test(word))
    return word.slice(0, -1);
  return word;
}

const STOP_WORDS = new Set(["a", "an", "and", "of", "or", "the", "with", "in"]);

/** Words USDA uses where people type something else. Only what token scoring cannot reach. */
const SYNONYMS: Record<string, string[]> = {
  oatmeal: ["oatmeal", "oats"],
  yoghurt: ["yogurt"],
  skim: ["skim", "nonfat"],
  grilled: ["grilled", "broiled"],
  spaghetti: ["spaghetti", "pasta"], // plain pasta is listed as "Pasta, cooked, enriched"
};

/** Typed state words rank foods but do not have to appear in the name. */
const SOFT_TOKENS = new Set(["cooked", "raw", "uncooked"]);
const COOKED_WORDS = new Set([
  "cooked", "roasted", "boiled", "baked", "broiled", "grilled", "steamed",
  "fried", "braised", "stewed",
]); // prettier-ignore
const RAW_WORDS = new Set(["raw", "uncooked", "fresh", "unprepared"]);
/** Preferred cooking methods when the user typed "cooked" without a method. */
const METHOD_BONUS: Record<string, number> = {
  roasted: 1.5,
  boiled: 1.5,
  broiled: 1.5,
  steamed: 1.5,
  heat: 1.5, // USDA's "cooked, dry heat" for fish
  baked: 0.5,
};

/** Processed or prepared qualifiers; a food carrying one the user did not type drops. */
const STRONG_PENALTY = new Set([
  "breaded", "battered", "canned", "frozen", "dehydrated", "imitation",
  "substitute", "infant", "formula", "restaurant", "babyfood", "mix",
  "solution", "fried", "meatless", "canadian", "turkey", "backrib", "pre", "rendered",
]); // prettier-ignore
const MILD_PENALTY = new Set([
  "dried", "salted", "smoked", "sweetened", "flavored", "fortified", "prepared",
  "unenriched", "lowfat", "light", "sprouted", "salt", "buttermilk", "evaporated",
  "condensed", "free", "vegetable", "fruit", "spinach", "homemade",
  "gluten", "refrigerated", "bran", "flour",
]); // prettier-ignore
const PENALISED_CATEGORIES = [
  "Baby Foods",
  "Fast Foods",
  "Restaurant Foods",
  "Meals, Entrees, and Side Dishes",
  "American Indian/Alaska Native Foods",
  "Sausages and Luncheon Meats",
];
/** Generic first words that name a group, so they do not count as extra head words. */
const GENERIC_HEADS = new Set([
  "pork", "beef", "lamb", "veal", "fish", "cereal",
]); // prettier-ignore
/** The variant of a head food people mean when they name nothing more specific. */
const DEFAULT_WORDS: Record<string, string[]> = {
  rice: ["white", "long", "grain", "regular"],
  chicken: ["broiler", "fryer"],
  beef: ["85"],
  yogurt: ["plain", "nonfat"],
  milk: ["fluid", "3", "25"],
  potato: ["flesh"],
  bread: ["white"],
  fish: ["atlantic", "farmed"],
  cheese: ["creamed", "whole"], // cottage cheese; whole-milk mozzarella
  pork: ["whole"],
  pasta: ["enriched"],
};

interface PreparedFood {
  words: string[];
  segments: string[][];
  brandWords: string[];
}

const prepared = new WeakMap<Food, PreparedFood>();

function prepare(food: Food): PreparedFood {
  let entry = prepared.get(food);
  if (!entry) {
    const name = food.name.replace(/\s*\(includes[^)]*\)/i, "");
    const segments = name.split(",").map((segment) =>
      words(segment)
        .filter((w) => !STOP_WORDS.has(w))
        .map(stem),
    );
    const brandWords = (name.match(/\b[A-Z]{3,}\b/g) ?? []).map((w) =>
      w.toLowerCase(),
    );
    entry = { words: segments.flat(), segments, brandWords };
    prepared.set(food, entry);
  }
  return entry;
}

interface Query {
  /** One entry per typed word; any alternative satisfies it. */
  required: string[][];
  typed: Set<string>;
  cooked: boolean;
  raw: boolean;
}

function parseQuery(text: string): Query {
  const tokens = words(text).filter((w) => !STOP_WORDS.has(w));
  const required = tokens
    .filter((t) => !SOFT_TOKENS.has(t))
    .map((t) => (SYNONYMS[t] ?? [t]).map(stem));
  const typed = new Set(required.flat());
  const raw = tokens.some((t) => t === "raw" || t === "uncooked");
  const cooked = tokens.some((t) => COOKED_WORDS.has(t));
  return { required, typed, cooked, raw };
}

/** State preference: typed state wins, otherwise the plain raw entry USDA lists. */
function stateScore(p: PreparedFood, q: Query): number {
  const isRaw = p.words.some((w) => RAW_WORDS.has(w));
  const isCooked = p.words.some((w) => COOKED_WORDS.has(w));
  if (q.cooked) {
    const method = Math.max(0, ...p.words.map((w) => METHOD_BONUS[w] ?? 0));
    return isCooked ? 5 + method : -5;
  }
  if (q.raw) return isRaw ? 5 : isCooked ? -5 : 0;
  return isRaw ? 3 : isCooked ? -2 : 0;
}

/** Higher is better. `missing` counts typed words the name lacks. */
function score(food: Food, q: Query): { total: number; missing: number } {
  const p = prepare(food);
  const first = p.segments[0] ?? [];
  const second = p.segments[1] ?? [];
  let total = 0;
  let missing = 0;
  for (const alts of q.required) {
    if (alts.some((a) => p.words.includes(a))) {
      total += 10;
      if (alts.some((a) => first.includes(a))) total += 6;
      else if (alts.some((a) => second.includes(a))) total += 3;
    } else if (
      alts.some(
        (a) =>
          a.length >= 3 &&
          !/^\d/.test(a) &&
          p.words.some((w) => w.startsWith(a)),
      )
    ) {
      total += 4; // a word being typed
    } else {
      missing++;
    }
  }
  // "chicken breast" means a food headed "Chicken...", not "Chicken breast tenders...".
  // "Pork, cured, bacon": the group word is not extra, the cut or curing is.
  const extraHead = first.filter(
    (w) => !q.typed.has(w) && !GENERIC_HEADS.has(w),
  ).length;
  total += extraHead === 0 ? 4 : -3 * extraHead;
  total += stateScore(p, q);
  p.words.forEach((w, i) => {
    if (q.typed.has(w)) return;
    if (STRONG_PENALTY.has(w)) total -= 8;
    else if (
      MILD_PENALTY.has(w) &&
      !(
        w === "salt" && p.words.slice(Math.max(0, i - 2), i).includes("without")
      )
    )
      total -= 3;
  });
  if (p.brandWords.some((w) => !q.typed.has(w))) total -= 6;
  if (PENALISED_CATEGORIES.includes(food.category)) total -= 10;
  const wantsSkin = q.typed.has("skin");
  if (p.words.includes(wantsSkin ? "skin" : "only") && p.words.includes("meat"))
    total += 2;
  const whole = p.words.indexOf("whole");
  if (whole >= 0 && !q.typed.has("whole")) {
    // "whole wheat" is a variant, "whole milk" is not.
    if (["wheat", "grain"].includes(p.words[whole + 1] ?? "")) total -= 3;
    else if (p.words[whole + 1] !== "milk" || first[0] === "cheese") total += 3;
  }
  // Whey the dairy by-product is rarely what someone logging "whey" means.
  if (first[0] === "whey" && !q.typed.has("acid") && !q.typed.has("sweet"))
    total -= 20;
  for (const w of DEFAULT_WORDS[first[0] ?? ""] ?? [])
    if (p.words.includes(w)) total += 2;
  return { total: total - p.words.length * 0.4, missing };
}

/**
 * Ranks foods for a typed ingredient. Every typed word must match (a prefix counts while
 * typing); only when nothing does, foods matching more than half the words are returned.
 */
export function searchFoods(db: FoodDb, query: string, limit = 10): Food[] {
  const q = parseQuery(query);
  if (q.required.length === 0 || limit <= 0) return [];
  const full: { food: Food; total: number }[] = [];
  const partial: { food: Food; total: number }[] = [];
  for (const food of db.foods) {
    const { total, missing } = score(food, q);
    if (missing === 0) full.push({ food, total });
    else if (missing * 2 < q.required.length) partial.push({ food, total });
  }
  const hits = full.length > 0 ? full : partial;
  hits.sort((a, b) => b.total - a.total || a.food.id - b.food.id);
  return hits.slice(0, limit).map((hit) => hit.food);
}

/** Nutrients for a weight of food, scaled from the per-100 g values. Missing values stay null. */
export function nutrientsFor(food: Food, grams: number): NutrientValues {
  const factor = grams / 100;
  const result: NutrientValues = {};
  NUTRIENT_KEYS.forEach((key, i) => {
    const value = food.n[i];
    result[key] =
      value === null || value === undefined
        ? null
        : Math.round(value * factor * 1000) / 1000;
  });
  return result;
}
