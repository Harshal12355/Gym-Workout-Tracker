import type { Goal } from "../features/settings/profile";
import type { NutrientKey } from "./nutrition";

// Everything here is an estimate from population equations, not medical advice.
export const targetsNote =
  "Estimates from standard equations and US Dietary Reference Intakes. They are a starting point, not medical advice.";

export type Sex = "female" | "male";
export type Activity =
  "sedentary" | "light" | "moderate" | "active" | "very_active";
export type NutritionGoal = "lose" | "maintain" | "gain";

export interface MacroTargets {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface NutritionSettings {
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  activity: Activity;
  goal: NutritionGoal;
  /** Weight change in kg per week, 0–1. Unset means the default for the goal. */
  rate?: number | null;
  /** A manual override of the calculated macros. */
  targets?: MacroTargets | null;
}

export const activityMultipliers: Record<Activity, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

const kcalPerKgFat = 7700;
const defaultDeficit = 500;
const defaultSurplus = 275;
const maxSurplus = 500;
const minKcal: Record<Sex, number> = { female: 1200, male: 1500 };
const proteinPerKg: Record<NutritionGoal, number> = {
  lose: 2.0,
  maintain: 1.6,
  gain: 1.8,
};
// Strength and hypertrophy training get a little more protein.
const liftingProteinBonus = 0.2;
const maxProteinShare = 0.35;
const fatShare = 0.27;
const minFatPerKg = 0.6;
export const minAge = 19;

export function ageIn(year: number, birthYear: number): number {
  return year - birthYear;
}

/** Mifflin–St Jeor resting energy use in kcal/day. */
export function bmr(
  sex: Sex,
  weightKg: number,
  heightCm: number,
  age: number,
): number {
  return (
    10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161)
  );
}

export interface NutritionPlan {
  bmr: number;
  tdee: number;
  macros: MacroTargets;
  /** True when the macros come from the user's override, not the equations. */
  manual: boolean;
}

function calculatedMacros(
  settings: NutritionSettings,
  tdee: number,
  trainingGoal: Goal | undefined,
): MacroTargets {
  const { sex, weightKg, goal } = settings;
  const rate = settings.rate ?? undefined;
  let kcal = tdee;
  if (goal === "lose") {
    const deficit =
      rate === undefined ? defaultDeficit : (rate * kcalPerKgFat) / 7;
    // The floor must not push a small person above maintenance.
    kcal = Math.min(tdee, Math.max(tdee - deficit, minKcal[sex]));
  } else if (goal === "gain") {
    const surplus =
      rate === undefined ? defaultSurplus : (rate * kcalPerKgFat) / 7;
    kcal = tdee + Math.min(surplus, maxSurplus);
  }
  kcal = Math.round(kcal);
  const lifting = trainingGoal === "strength" || trainingGoal === "hypertrophy";
  const perKg = proteinPerKg[goal] + (lifting ? liftingProteinBonus : 0);
  // The cap stops a heavy person on a low-calorie target from getting protein that eats the whole budget.
  const protein = Math.round(
    Math.min(perKg * weightKg, (maxProteinShare * kcal) / 4),
  );
  const fat = Math.round(
    Math.max((fatShare * kcal) / 9, minFatPerKg * weightKg),
  );
  const carbs = Math.max(0, Math.round((kcal - 4 * protein - 9 * fat) / 4));
  return { kcal, protein_g: protein, carbs_g: carbs, fat_g: fat };
}

/** `now` only supplies the year for age. Age ignores birthdays, which is fine for an estimate. */
export function computePlan(
  settings: NutritionSettings,
  trainingGoal: Goal | undefined,
  now: Date,
): NutritionPlan {
  const age = ageIn(now.getFullYear(), settings.birthYear);
  const resting = bmr(settings.sex, settings.weightKg, settings.heightCm, age);
  const tdee = resting * activityMultipliers[settings.activity];
  const manual = Boolean(settings.targets);
  return {
    bmr: resting,
    tdee,
    macros: settings.targets ?? calculatedMacros(settings, tdee, trainingGoal),
    manual,
  };
}

/** Throws on the first problem, using the same limits as firestore.rules plus the adult age floor. */
export function validateNutritionSettings(
  settings: NutritionSettings,
  now: Date,
): void {
  const inRange = (value: unknown, min: number, max: number) =>
    typeof value === "number" && value >= min && value <= max;
  if (!(["female", "male"] as string[]).includes(settings.sex))
    throw new Error("Choose female or male.");
  if (
    !Number.isInteger(settings.birthYear) ||
    !inRange(settings.birthYear, 1900, now.getFullYear() - minAge)
  )
    throw new Error(`These targets are for adults ${minAge} and over.`);
  if (!inRange(settings.heightCm, 50, 260))
    throw new Error("Height must be 50–260 cm.");
  if (!inRange(settings.weightKg, 20, 500))
    throw new Error("Weight must be 20–500 kg.");
  if (!Object.keys(activityMultipliers).includes(settings.activity))
    throw new Error("Choose an activity level.");
  if (!["lose", "maintain", "gain"].includes(settings.goal))
    throw new Error("Choose lose, maintain or gain.");
  if (settings.rate != null && !inRange(settings.rate, 0, 1))
    throw new Error("Rate must be 0–1 kg per week.");
  const t = settings.targets;
  if (
    t &&
    !(
      inRange(t.kcal, 0, 10_000) &&
      inRange(t.protein_g, 0, 2000) &&
      inRange(t.carbs_g, 0, 2000) &&
      inRange(t.fat_g, 0, 2000)
    )
  )
    throw new Error("Manual targets are out of range.");
}

export type TargetKind = "rda" | "ai" | "limit";
export interface NutrientTarget {
  amount: number;
  /** RDA and AI are goals to reach; a limit is a ceiling. */
  kind: TargetKind;
}

type Band = 0 | 1 | 2 | 3;

/** 19–30, 31–50, 51–70, over 70. */
export function ageBand(age: number): Band {
  return age <= 30 ? 0 : age <= 50 ? 1 : age <= 70 ? 2 : 3;
}

// Adult values from the NIH Office of Dietary Supplements fact sheets and the
// National Academies DRI tables (not pregnancy or lactation). A number means the
// same for all four bands; an array is [19–30, 31–50, 51–70, over 70].
type Amount = number | [number, number, number, number];
interface Dri {
  kind: TargetKind;
  female: Amount;
  male: Amount;
}
const dri: Partial<Record<NutrientKey, Dri>> = {
  // Total fiber AI (14 g per 1000 kcal at the reference intake).
  fiber_g: { kind: "ai", female: [25, 25, 21, 21], male: [38, 38, 30, 30] },
  potassium_mg: { kind: "ai", female: 2600, male: 3400 },
  calcium_mg: {
    kind: "rda",
    female: [1000, 1000, 1200, 1200],
    male: [1000, 1000, 1000, 1200],
  },
  iron_mg: { kind: "rda", female: [18, 18, 8, 8], male: 8 },
  magnesium_mg: {
    kind: "rda",
    female: [310, 320, 320, 320],
    male: [400, 420, 420, 420],
  },
  phosphorus_mg: { kind: "rda", female: 700, male: 700 },
  zinc_mg: { kind: "rda", female: 8, male: 11 },
  vit_a_rae_ug: { kind: "rda", female: 700, male: 900 },
  vit_c_mg: { kind: "rda", female: 75, male: 90 },
  vit_d_ug: { kind: "rda", female: [15, 15, 15, 20], male: [15, 15, 15, 20] },
  vit_e_mg: { kind: "rda", female: 15, male: 15 },
  vit_k_ug: { kind: "ai", female: 90, male: 120 },
  thiamin_mg: { kind: "rda", female: 1.1, male: 1.2 },
  riboflavin_mg: { kind: "rda", female: 1.1, male: 1.3 },
  niacin_mg: { kind: "rda", female: 14, male: 16 },
  vit_b6_mg: {
    kind: "rda",
    female: [1.3, 1.3, 1.5, 1.5],
    male: [1.3, 1.3, 1.7, 1.7],
  },
  folate_dfe_ug: { kind: "rda", female: 400, male: 400 },
  vit_b12_ug: { kind: "rda", female: 2.4, male: 2.4 },
};

const sodiumLimitMg = 2300;
const satFatKcalShare = 0.1;

/**
 * Daily micronutrient targets for an adult. Sodium is the NAM chronic-disease
 * risk reduction limit; saturated fat is under 10% of calories (Dietary
 * Guidelines for Americans), in grams from the day's calorie target. Cholesterol
 * and sugars have no target. Added sugar is not tracked.
 */
export function nutrientTargets(
  sex: Sex,
  age: number,
  kcal: number,
): Partial<Record<NutrientKey, NutrientTarget>> {
  const band = ageBand(age);
  const out: Partial<Record<NutrientKey, NutrientTarget>> = {};
  for (const [key, row] of Object.entries(dri) as [NutrientKey, Dri][]) {
    const value = row[sex];
    out[key] = {
      amount: typeof value === "number" ? value : value[band],
      kind: row.kind,
    };
  }
  out.sodium_mg = { amount: sodiumLimitMg, kind: "limit" };
  out.sat_fat_g = { amount: (satFatKcalShare * kcal) / 9, kind: "limit" };
  return out;
}
