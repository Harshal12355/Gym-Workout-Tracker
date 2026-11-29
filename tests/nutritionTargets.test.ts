import { describe, expect, it } from "vitest";
import {
  ageBand,
  bmr,
  computePlan,
  nutrientTargets,
  validateNutritionSettings,
  type NutritionSettings,
} from "../src/domain/nutritionTargets";

const now = new Date(2026, 5, 1);
const base: NutritionSettings = {
  sex: "female",
  birthYear: 1996, // 30 in 2026
  heightCm: 165,
  weightKg: 60,
  activity: "light",
  goal: "maintain",
};

describe("bmr", () => {
  it("applies Mifflin–St Jeor for each sex", () => {
    // Female 30 y, 165 cm, 60 kg: 600 + 1031.25 - 150 - 161 = 1320.25.
    expect(bmr("female", 60, 165, 30)).toBe(1320.25);
    // Male 40 y, 180 cm, 85 kg: 850 + 1125 - 200 + 5 = 1780.
    expect(bmr("male", 85, 180, 40)).toBe(1780);
  });
});

describe("computePlan", () => {
  it("maintains: female 30, 165 cm, 60 kg, light activity", () => {
    const plan = computePlan(base, undefined, now);
    // TDEE 1320.25 * 1.375 = 1815.34 -> 1815 kcal.
    // Protein 1.6 * 60 = 96 g. Fat 27% of 1815 / 9 = 54.45 -> 54 g.
    // Carbs (1815 - 4*96 - 9*54) / 4 = 945 / 4 = 236.25 -> 236 g.
    expect(plan.bmr).toBe(1320.25);
    expect(plan.tdee).toBeCloseTo(1815.34375);
    expect(plan.macros).toEqual({
      kcal: 1815,
      protein_g: 96,
      carbs_g: 236,
      fat_g: 54,
    });
    expect(plan.manual).toBe(false);
  });

  const male: NutritionSettings = {
    sex: "male",
    birthYear: 1986, // 40
    heightCm: 180,
    weightKg: 85,
    activity: "moderate",
    goal: "lose",
  };
  it("loses with the default 500 kcal deficit and extra protein for hypertrophy", () => {
    // TDEE 1780 * 1.55 = 2759; minus 500 = 2259 kcal.
    // Protein (2.0 + 0.2) * 85 = 187 g (cap 0.35 * 2259 / 4 = 197.7 g does not bite).
    // Fat 0.27 * 2259 / 9 = 67.77 -> 68 g. Carbs (2259 - 748 - 612) / 4 = 224.75 -> 225 g.
    expect(computePlan(male, "hypertrophy", now).macros).toEqual({
      kcal: 2259,
      protein_g: 187,
      carbs_g: 225,
      fat_g: 68,
    });
  });
  it("uses the weekly rate: 0.25 kg/week is 0.25 * 7700 / 7 = 275 kcal a day", () => {
    expect(
      computePlan({ ...male, rate: 0.25 }, undefined, now).macros.kcal,
    ).toBe(
      2484, // 2759 - 275
    );
  });
  it("treats an explicit rate of 0 as no deficit", () => {
    expect(computePlan({ ...male, rate: 0 }, undefined, now).macros.kcal).toBe(
      2759,
    );
  });
  it("does not add the lifting protein bonus for endurance or general", () => {
    const plan = computePlan(male, "endurance", now);
    expect(plan.macros.protein_g).toBe(170); // 2.0 * 85
  });
  it("floors a female deficit at 1200 kcal", () => {
    const small: NutritionSettings = {
      sex: "female",
      birthYear: 1986, // 40
      heightCm: 155,
      weightKg: 50,
      activity: "light",
      goal: "lose",
    };
    // BMR 500 + 968.75 - 200 - 161 = 1107.75; TDEE 1523.2; minus 500 = 1023.2 -> floor 1200.
    // Protein 2.0 * 50 = 100 g. Fat 0.27 * 1200 / 9 = 36 g. Carbs (1200 - 400 - 324) / 4 = 119 g.
    const plan = computePlan(small, undefined, now);
    expect(plan.tdee).toBeCloseTo(1523.2, 1);
    expect(plan.macros).toEqual({
      kcal: 1200,
      protein_g: 100,
      carbs_g: 119,
      fat_g: 36,
    });
  });
  it("floors a male deficit at 1500 kcal", () => {
    // BMR 600 + 1000 - 350 + 5 = 1255; TDEE 1725.6; minus 500 = 1225.6 -> floor 1500.
    const small: NutritionSettings = {
      sex: "male",
      birthYear: 1956,
      heightCm: 160,
      weightKg: 60,
      activity: "light",
      goal: "lose",
    };
    expect(computePlan(small, undefined, now).macros.kcal).toBe(1500);
  });
  it("never sets a lose target above maintenance, even below the floor", () => {
    // Female 60 y, 150 cm, 45 kg, sedentary: BMR 926.5, TDEE 1111.8 is under the 1200 floor.
    const tiny: NutritionSettings = {
      sex: "female",
      birthYear: 1966,
      heightCm: 150,
      weightKg: 45,
      activity: "sedentary",
      goal: "lose",
    };
    expect(computePlan(tiny, undefined, now).macros.kcal).toBe(1112);
  });
  it("does not floor maintenance below the minimums", () => {
    const small: NutritionSettings = {
      sex: "female",
      birthYear: 1966,
      heightCm: 150,
      weightKg: 45,
      activity: "sedentary",
      goal: "maintain",
    };
    expect(computePlan(small, undefined, now).macros.kcal).toBe(1112);
  });
  it("gains with a 275 kcal surplus and strength protein", () => {
    const gain: NutritionSettings = {
      sex: "female",
      birthYear: 2001, // 25
      heightCm: 170,
      weightKg: 64,
      activity: "active",
      goal: "gain",
    };
    // BMR 640 + 1062.5 - 125 - 161 = 1416.5; TDEE 1416.5 * 1.725 = 2443.46; + 275 = 2718.46 -> 2718.
    // Protein (1.8 + 0.2) * 64 = 128 g. Fat 0.27 * 2718 / 9 = 81.54 -> 82 g.
    // Carbs (2718 - 512 - 738) / 4 = 1468 / 4 = 367 g.
    expect(computePlan(gain, "strength", now).macros).toEqual({
      kcal: 2718,
      protein_g: 128,
      carbs_g: 367,
      fat_g: 82,
    });
    // A 1 kg/week request is capped at a 500 kcal surplus: 2443.46 + 500 = 2943.
    expect(computePlan({ ...gain, rate: 1 }, undefined, now).macros.kcal).toBe(
      2943,
    );
  });
  it("caps protein at 35% of calories", () => {
    const heavy: NutritionSettings = {
      sex: "male",
      birthYear: 1986,
      heightCm: 170,
      weightKg: 200,
      activity: "sedentary",
      goal: "lose",
    };
    // BMR 2000 + 1062.5 - 200 + 5 = 2867.5; TDEE 3441; kcal 2941.
    // Uncapped protein 400 g = 1600 kcal (54%); capped at 0.35 * 2941 / 4 = 257.3 -> 257 g.
    expect(computePlan(heavy, undefined, now).macros.protein_g).toBe(257);
  });
  it("returns a manual override unchanged but still reports BMR", () => {
    const targets = { kcal: 2000, protein_g: 150, carbs_g: 200, fat_g: 60 };
    const plan = computePlan({ ...base, targets }, undefined, now);
    expect(plan.macros).toEqual(targets);
    expect(plan.manual).toBe(true);
    expect(plan.bmr).toBe(1320.25);
  });
});

describe("validateNutritionSettings", () => {
  it("accepts valid settings, with and without optional fields", () => {
    expect(() => validateNutritionSettings(base, now)).not.toThrow();
    expect(() =>
      validateNutritionSettings(
        {
          ...base,
          rate: 0.5,
          targets: { kcal: 2000, protein_g: 1, carbs_g: 1, fat_g: 1 },
        },
        now,
      ),
    ).not.toThrow();
    expect(() =>
      validateNutritionSettings({ ...base, rate: null, targets: null }, now),
    ).not.toThrow();
  });
  it("allows a 19-year-old but not an 18-year-old", () => {
    expect(() =>
      validateNutritionSettings({ ...base, birthYear: 2007 }, now),
    ).not.toThrow();
    expect(() =>
      validateNutritionSettings({ ...base, birthYear: 2008 }, now),
    ).toThrow("adults 19");
  });
  it.each([
    ["a non-integer birth year", { birthYear: 1990.5 }],
    ["a height of 40 cm", { heightCm: 40 }],
    ["a weight of 600 kg", { weightKg: 600 }],
    ["an unknown activity", { activity: "couch" }],
    ["a rate above 1", { rate: 1.1 }],
    [
      "manual targets out of range",
      { targets: { kcal: 99999, protein_g: 1, carbs_g: 1, fat_g: 1 } },
    ],
  ])("rejects %s", (_name, change) => {
    expect(() =>
      validateNutritionSettings(
        { ...base, ...change } as NutritionSettings,
        now,
      ),
    ).toThrow();
  });
});

describe("ageBand", () => {
  it("splits at 30, 50 and 70, using the first band for 19", () => {
    expect([19, 30, 31, 50, 51, 70, 71, 90].map(ageBand)).toEqual([
      0, 0, 1, 1, 2, 2, 3, 3,
    ]);
  });
});

describe("nutrientTargets", () => {
  it("returns the adult RDA and AI values by sex and age", () => {
    const woman25 = nutrientTargets("female", 25, 2000);
    expect(woman25.iron_mg).toEqual({ amount: 18, kind: "rda" });
    expect(woman25.magnesium_mg?.amount).toBe(310);
    expect(woman25.fiber_g).toEqual({ amount: 25, kind: "ai" });
    expect(woman25.calcium_mg?.amount).toBe(1000);
    const woman55 = nutrientTargets("female", 55, 2000);
    expect(woman55.iron_mg?.amount).toBe(8);
    expect(woman55.calcium_mg?.amount).toBe(1200);
    expect(woman55.vit_b6_mg?.amount).toBe(1.5);
    const man35 = nutrientTargets("male", 35, 2000);
    expect(man35.magnesium_mg?.amount).toBe(420);
    expect(man35.zinc_mg?.amount).toBe(11);
    expect(man35.potassium_mg).toEqual({ amount: 3400, kind: "ai" });
    const man75 = nutrientTargets("male", 75, 2000);
    expect(man75.calcium_mg?.amount).toBe(1200);
    expect(man75.vit_d_ug?.amount).toBe(20);
    expect(man75.vit_b6_mg?.amount).toBe(1.7);
    expect(man75.fiber_g?.amount).toBe(30);
    expect(nutrientTargets("male", 60, 2000).calcium_mg?.amount).toBe(1000);
  });
  it("sets limits for sodium and saturated fat (10% of calories)", () => {
    const targets = nutrientTargets("male", 30, 2250);
    expect(targets.sodium_mg).toEqual({ amount: 2300, kind: "limit" });
    // 0.10 * 2250 kcal / 9 kcal per g = 25 g.
    expect(targets.sat_fat_g?.kind).toBe("limit");
    expect(targets.sat_fat_g?.amount).toBeCloseTo(25);
  });
  it("has no target for cholesterol or sugars", () => {
    const targets = nutrientTargets("female", 30, 2000);
    expect(targets.chol_mg).toBeUndefined();
    expect(targets.sugar_g).toBeUndefined();
  });
});
