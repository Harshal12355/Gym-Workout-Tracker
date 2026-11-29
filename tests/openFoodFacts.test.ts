import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  foodFromProduct,
  isValidBarcode,
  lookupBarcode,
  mapNutriments,
  parseProduct,
} from "../src/domain/openFoodFacts";
import { nutrientsFor } from "../src/domain/foodDb";

function fakeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
    clear: () => data.clear(),
  };
}

const body = {
  status: 1,
  product: {
    product_name: "Oat Bar",
    brands: "Acme, Other",
    serving_quantity: "40",
    nutriments: {
      "energy-kcal_100g": 400,
      proteins_100g: 10,
      sodium_100g: 0.2,
      "vitamin-a_100g": 0.0001,
    },
  },
};

function respond(json: unknown, status = 200) {
  return vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(JSON.stringify(json), { status })),
  );
}

beforeEach(() => vi.stubGlobal("localStorage", fakeStorage()));
afterEach(() => vi.unstubAllGlobals());

describe("isValidBarcode", () => {
  it("accepts 8 to 14 digits only", () => {
    for (const ok of ["12345678", "012345678905", "12345678901234"])
      expect(isValidBarcode(ok)).toBe(true);
    for (const bad of [
      "1234567",
      "123456789012345",
      "1234abcd",
      "",
      "../1234567",
    ])
      expect(isValidBarcode(bad)).toBe(false);
  });
});

describe("mapNutriments", () => {
  it("converts grams per 100 g to our units", () => {
    const n = mapNutriments({
      "energy-kcal_100g": 250,
      proteins_100g: 8.5,
      sodium_100g: 0.4,
      cholesterol_100g: 0.02,
      "vitamin-a_100g": 0.0001,
      "vitamin-d_100g": 0.000005,
    });
    expect(n.kcal).toBe(250);
    expect(n.protein_g).toBe(8.5);
    expect(n.sodium_mg).toBe(400);
    expect(n.chol_mg).toBe(20);
    expect(n.vit_a_rae_ug).toBe(100);
    expect(n.vit_d_ug).toBe(5);
  });

  it("leaves missing nutrients null, never 0", () => {
    const n = mapNutriments({ "energy-kcal_100g": 100 });
    expect(n.fat_g).toBeNull();
    expect(n.vit_b12_ug).toBeNull();
    expect(Object.keys(n)).toHaveLength(26);
    expect(mapNutriments(undefined).kcal).toBeNull();
  });

  it("accepts numeric strings and rejects negatives and junk", () => {
    const n = mapNutriments({
      "energy-kcal_100g": "120.5",
      proteins_100g: "abc",
      fat_100g: -3,
      carbohydrates_100g: Infinity,
      fiber_100g: "",
    });
    expect(n.kcal).toBe(120.5);
    expect(n.protein_g).toBeNull();
    expect(n.fat_g).toBeNull();
    expect(n.carbs_g).toBeNull();
    expect(n.fiber_g).toBeNull();
  });

  it("falls back to kJ for energy and salt for sodium only when needed", () => {
    expect(mapNutriments({ "energy-kj_100g": 418.4 }).kcal).toBe(100);
    expect(mapNutriments({ salt_100g: 2.5 }).sodium_mg).toBe(1000);
    expect(mapNutriments({ salt_100g: 2.5, sodium_100g: 0.1 }).sodium_mg).toBe(
      100,
    );
  });
});

describe("parseProduct", () => {
  it("reads name, first brand and serving", () => {
    const product = parseProduct("12345678", body);
    expect(product).toMatchObject({
      code: "12345678",
      name: "Oat Bar",
      brand: "Acme",
      servingGrams: 40,
    });
  });

  it("returns null for status 0 and malformed bodies", () => {
    expect(parseProduct("12345678", { status: 0 })).toBeNull();
    expect(parseProduct("12345678", null)).toBeNull();
    expect(parseProduct("12345678", { status: 1, product: "x" })).toBeNull();
  });

  it("falls back to a placeholder name and drops bad servings", () => {
    const product = parseProduct("12345678", {
      status: 1,
      product: { product_name: 5, serving_quantity: -1 },
    });
    expect(product?.name).toBe("Product 12345678");
    expect(product?.servingGrams).toBeNull();
  });
});

describe("foodFromProduct", () => {
  it("scales like a USDA food", () => {
    const product = parseProduct("12345678", body);
    if (!product) throw new Error("no product");
    const food = foodFromProduct(product);
    expect(nutrientsFor(food, 30).kcal).toBe(120);
    expect(nutrientsFor(food, 30).fat_g).toBeNull();
    expect(food.portions).toEqual([{ label: "1 serving", grams: 40 }]);
  });
});

describe("lookupBarcode", () => {
  it("rejects invalid codes without calling the network", async () => {
    const fetchMock = respond(body);
    vi.stubGlobal("fetch", fetchMock);
    await expect(lookupBarcode("12ab")).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns null when the product is not found", async () => {
    vi.stubGlobal("fetch", respond({ status: 0, status_verbose: "no" }, 404));
    expect(await lookupBarcode("12345678")).toBeNull();
    vi.stubGlobal("fetch", respond({ status: 0 }));
    expect(await lookupBarcode("12345679")).toBeNull();
  });

  it("throws on server errors", async () => {
    vi.stubGlobal("fetch", respond({}, 500));
    await expect(lookupBarcode("12345678")).rejects.toThrow("500");
  });

  it("caches a hit so the second lookup works offline", async () => {
    const fetchMock = respond(body);
    vi.stubGlobal("fetch", fetchMock);
    const first = await lookupBarcode("12345678");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(() => Promise.reject(new Error("offline"))),
    );
    expect(await lookupBarcode("12345678")).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain(
      "https://world.openfoodfacts.org/api/v2/product/12345678.json?fields=",
    );
  });

  it("does not cache misses", async () => {
    vi.stubGlobal("fetch", respond({ status: 0 }));
    await lookupBarcode("12345678");
    expect(localStorage.length).toBe(0);
  });

  it("keeps at most 200 products, dropping the least recently used", async () => {
    vi.stubGlobal("fetch", respond(body));
    vi.useFakeTimers();
    try {
      for (let i = 0; i < 201; i++) {
        vi.setSystemTime(1000 + i);
        await lookupBarcode(String(10000000 + i));
      }
    } finally {
      vi.useRealTimers();
    }
    expect(localStorage.length).toBe(200);
    expect(localStorage.getItem("gym.off.10000000")).toBeNull();
    expect(localStorage.getItem("gym.off.10000200")).not.toBeNull();
  });

  it("evicts a corrupt cache entry first instead of failing", async () => {
    localStorage.setItem("gym.off.88888888", "{not json");
    vi.stubGlobal("fetch", respond(body));
    vi.useFakeTimers();
    try {
      for (let i = 0; i < 200; i++) {
        vi.setSystemTime(1000 + i);
        await lookupBarcode(String(10000000 + i));
      }
    } finally {
      vi.useRealTimers();
    }
    expect(localStorage.length).toBe(200);
    expect(localStorage.getItem("gym.off.88888888")).toBeNull();
  });
});
