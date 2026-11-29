import { NUTRIENT_KEYS, type Food } from "./foodDb";
import type { NutrientKey, Nutrients } from "./nutrition";

/**
 * Privacy: the only thing sent to Open Food Facts is the barcode number, in the
 * URL. No account, workout or meal data leaves the device.
 */
const endpoint = "https://world.openfoodfacts.org/api/v2/product";
const fields =
  "code,product_name,brands,serving_size,serving_quantity,nutriments";
const timeoutMs = 10_000;
const cachePrefix = "gym.off.";
const cacheLimit = 200;
const maxServingGrams = 5000;

export interface OffProduct {
  code: string;
  name: string;
  brand: string | null;
  servingGrams: number | null;
  /** Per 100 g in our units; null means Open Food Facts has no value. */
  per100g: Nutrients;
}

export function isValidBarcode(code: string): boolean {
  return /^\d{8,14}$/.test(code);
}

/**
 * Open Food Facts field per nutrient, and the factor to our unit. Energy is
 * handled separately. OFF stores most nutrients as grams per 100 g.
 */
const gramsToMg = 1000;
const gramsToUg = 1_000_000;
const nutrientFields: [NutrientKey, string, number][] = [
  ["protein_g", "proteins_100g", 1],
  ["carbs_g", "carbohydrates_100g", 1],
  ["fat_g", "fat_100g", 1],
  ["fiber_g", "fiber_100g", 1],
  ["sugar_g", "sugars_100g", 1],
  ["sat_fat_g", "saturated-fat_100g", 1],
  ["chol_mg", "cholesterol_100g", gramsToMg],
  ["sodium_mg", "sodium_100g", gramsToMg],
  ["potassium_mg", "potassium_100g", gramsToMg],
  ["calcium_mg", "calcium_100g", gramsToMg],
  ["iron_mg", "iron_100g", gramsToMg],
  ["magnesium_mg", "magnesium_100g", gramsToMg],
  ["phosphorus_mg", "phosphorus_100g", gramsToMg],
  ["zinc_mg", "zinc_100g", gramsToMg],
  // Assumes OFF's vitamin A is retinol activity equivalents.
  ["vit_a_rae_ug", "vitamin-a_100g", gramsToUg],
  ["vit_c_mg", "vitamin-c_100g", gramsToMg],
  ["vit_d_ug", "vitamin-d_100g", gramsToUg],
  ["vit_e_mg", "vitamin-e_100g", gramsToMg],
  ["vit_k_ug", "vitamin-k_100g", gramsToUg],
  ["thiamin_mg", "vitamin-b1_100g", gramsToMg],
  ["riboflavin_mg", "vitamin-b2_100g", gramsToMg],
  ["niacin_mg", "vitamin-pp_100g", gramsToMg],
  ["vit_b6_mg", "vitamin-b6_100g", gramsToMg],
  ["folate_dfe_ug", "vitamin-b9_100g", gramsToUg],
  ["vit_b12_ug", "vitamin-b12_100g", gramsToUg],
];
const kcalPerKj = 1 / 4.184;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** OFF sometimes sends numbers as strings. Negative, non-finite or non-numeric values count as missing. */
function amount(value: unknown): number | null {
  const number =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : NaN;
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function mapNutriments(nutriments: unknown): Nutrients {
  const source = isRecord(nutriments) ? nutriments : {};
  const result: Nutrients = {};
  const kcal =
    amount(source["energy-kcal_100g"]) ??
    (() => {
      const kj = amount(source["energy-kj_100g"]);
      return kj === null ? null : kj * kcalPerKj;
    })();
  result.kcal = kcal === null ? null : round(kcal);
  for (const [key, field, factor] of nutrientFields) {
    const value = amount(source[field]);
    result[key] = value === null ? null : round(value * factor);
  }
  // Salt is 2.5 times sodium; use it only when OFF gives no sodium.
  if (result.sodium_mg === null) {
    const salt = amount(source["salt_100g"]);
    if (salt !== null) result.sodium_mg = round((salt / 2.5) * gramsToMg);
  }
  return result;
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Validates an untrusted API response; null when it is not a usable product. */
export function parseProduct(code: string, body: unknown): OffProduct | null {
  if (!isRecord(body) || body.status !== 1 || !isRecord(body.product))
    return null;
  const product = body.product;
  const serving = amount(product.serving_quantity);
  const brand = text(product.brands, 200).split(",")[0]?.trim();
  return {
    code,
    name: text(product.product_name, 120) || `Product ${code}`,
    brand: brand ? brand : null,
    servingGrams:
      serving !== null && serving > 0 && serving <= maxServingGrams
        ? serving
        : null,
    per100g: mapNutriments(product.nutriments),
  };
}

function isProduct(value: unknown): value is OffProduct {
  return (
    isRecord(value) &&
    typeof value.code === "string" &&
    typeof value.name === "string" &&
    isRecord(value.per100g)
  );
}

function readCache(code: string): OffProduct | null {
  try {
    const raw = localStorage.getItem(cachePrefix + code);
    const saved: unknown = raw ? JSON.parse(raw) : null;
    if (!isRecord(saved) || !isProduct(saved.product)) return null;
    saved.t = Date.now();
    localStorage.setItem(cachePrefix + code, JSON.stringify(saved));
    return saved.product;
  } catch {
    return null;
  }
}

/** Keeps the most recently used products; the cache is a convenience, so failures are ignored. */
function writeCache(product: OffProduct): void {
  try {
    // A corrupt entry counts as oldest, so one bad record cannot stop eviction.
    const record = (key: string) => {
      try {
        const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
        return isRecord(saved) && typeof saved.t === "number" ? saved.t : 0;
      } catch {
        return 0;
      }
    };
    localStorage.setItem(
      cachePrefix + product.code,
      JSON.stringify({ t: Date.now(), product }),
    );
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(cachePrefix)) keys.push(key);
    }
    keys
      .sort((a, b) => record(a) - record(b))
      .slice(0, Math.max(0, keys.length - cacheLimit))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // Storage full or blocked: lookups still work online.
  }
}

/** Looks up a barcode. Returns null when Open Food Facts does not know it; throws on network or format errors. */
export async function lookupBarcode(code: string): Promise<OffProduct | null> {
  if (!isValidBarcode(code)) throw new Error("Barcodes have 8 to 14 digits.");
  const cached = readCache(code);
  if (cached) return cached;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${endpoint}/${code}.json?fields=${fields}`, {
      signal: controller.signal,
    });
    if (response.status === 404) return null;
    if (!response.ok)
      throw new Error(`Open Food Facts answered ${response.status}.`);
    const product = parseProduct(code, (await response.json()) as unknown);
    if (product) writeCache(product);
    return product;
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError")
      throw new Error("Open Food Facts took too long to answer.", { cause });
    throw cause;
  } finally {
    clearTimeout(timer);
  }
}

/** A product as a Food, so the confirm list, totals and logging work unchanged. */
export function foodFromProduct(product: OffProduct): Food {
  return {
    id: 0,
    name: product.name,
    category: product.brand ?? "Open Food Facts",
    n: NUTRIENT_KEYS.map((key) => product.per100g[key as NutrientKey] ?? null),
    portions: product.servingGrams
      ? [{ label: "1 serving", grams: product.servingGrams }]
      : [],
  };
}
