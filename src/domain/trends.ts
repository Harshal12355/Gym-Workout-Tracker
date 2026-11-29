import { addDays } from "./foodLog";
import { sumNutrients, type FoodEntry } from "./nutrition";
import type { NutritionGoal } from "./nutritionTargets";
import { displayWeight, type Unit } from "./workout";

export interface DayTotals {
  date: string;
  kcal: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
}

/** Totals for each day that has at least one entry, oldest first. A day with no entries is not listed. */
export function dailyTotals(entries: FoodEntry[]): DayTotals[] {
  const byDate = new Map<string, FoodEntry[]>();
  for (const entry of entries)
    byDate.set(entry.date, [...(byDate.get(entry.date) ?? []), entry]);
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, rows]) => {
      const totals = sumNutrients(rows);
      return {
        date,
        kcal: totals.kcal ?? 0,
        protein_g: totals.protein_g ?? null,
        carbs_g: totals.carbs_g ?? null,
        fat_g: totals.fat_g ?? null,
      };
    });
}

/** The `days` local dates ending on `last`, oldest first. */
export function dateRange(last: string, days: number): string[] {
  return Array.from({ length: days }, (_, index) =>
    addDays(last, index - days + 1),
  );
}

function average(values: (number | null)[]): number | null {
  const known = values.filter((value): value is number => value !== null);
  return known.length
    ? known.reduce((sum, value) => sum + value, 0) / known.length
    : null;
}

export interface NutritionTrend {
  /** One item per date in the range; kcal is null when nothing was logged that day. */
  days: { date: string; kcal: number | null }[];
  loggedDays: number;
  /** Averages count only logged days, so a day without a log is not a zero-calorie day. */
  avgKcal: number | null;
  avgProtein: number | null;
  avgCarbs: number | null;
  avgFat: number | null;
  /** Share of macro calories (4 kcal/g protein and carbs, 9 kcal/g fat), in percent; null with no data. */
  split: { protein: number; carbs: number; fat: number } | null;
}

export function nutritionTrend(
  entries: FoodEntry[],
  dates: string[],
): NutritionTrend {
  const inRange = new Set(dates);
  const totals = new Map(
    dailyTotals(entries.filter((entry) => inRange.has(entry.date))).map(
      (day) => [day.date, day],
    ),
  );
  const logged = [...totals.values()];
  const avgProtein = average(logged.map((day) => day.protein_g));
  const avgCarbs = average(logged.map((day) => day.carbs_g));
  const avgFat = average(logged.map((day) => day.fat_g));
  const energy = [
    (avgProtein ?? 0) * 4,
    (avgCarbs ?? 0) * 4,
    (avgFat ?? 0) * 9,
  ];
  const energyTotal = energy[0] + energy[1] + energy[2];
  return {
    days: dates.map((date) => ({ date, kcal: totals.get(date)?.kcal ?? null })),
    loggedDays: logged.length,
    avgKcal: average(logged.map((day) => day.kcal)),
    avgProtein,
    avgCarbs,
    avgFat,
    split:
      energyTotal > 0
        ? {
            protein: (energy[0] / energyTotal) * 100,
            carbs: (energy[1] / energyTotal) * 100,
            fat: (energy[2] / energyTotal) * 100,
          }
        : null,
  };
}

export interface WeightPoint {
  date: string;
  kg: number;
}

/** Whole days since 1970 for a YYYY-MM-DD key. UTC, so a daylight-saving change cannot shift a day. */
export function dayNumber(key: string): number {
  const [year = 0, month = 1, day = 1] = key.split("-").map(Number);
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000);
}

/**
 * For each point, the mean of the weights logged in the `window` days ending on that point's day.
 * Days without a weight are left out of the mean, not counted as zero. Points must be sorted by date.
 */
export function movingAverage(points: WeightPoint[], window = 7): number[] {
  return points.map((point, index) => {
    const end = dayNumber(point.date);
    let sum = 0;
    let count = 0;
    for (let at = index; at >= 0; at--) {
      if (end - dayNumber(points[at].date) >= window) break;
      sum += points[at].kg;
      count++;
    }
    return sum / count;
  });
}

/** Last minus first weight, or null with fewer than two weights. Points must be sorted by date. */
export function periodChange(points: WeightPoint[]): number | null {
  return points.length < 2 ? null : points[points.length - 1].kg - points[0].kg;
}

const rateWindowDays = 28;
const rateMinSpanDays = 14;
const rateMinPoints = 3;

/**
 * Weight change per week from a least-squares line through the weights of the 28 days ending on the
 * latest one. Null unless there are at least 3 weights spanning 14 days, because a shorter span
 * mostly shows water weight. Points must be sorted by date.
 */
export function weeklyRate(points: WeightPoint[]): number | null {
  if (!points.length) return null;
  const end = dayNumber(points[points.length - 1].date);
  const recent = points.filter(
    (point) => end - dayNumber(point.date) < rateWindowDays,
  );
  if (recent.length < rateMinPoints) return null;
  const xs = recent.map((point) => dayNumber(point.date));
  if (end - xs[0] < rateMinSpanDays) return null;
  const meanX = xs.reduce((sum, x) => sum + x, 0) / xs.length;
  const meanY =
    recent.reduce((sum, point) => sum + point.kg, 0) / recent.length;
  let covariance = 0;
  let variance = 0;
  recent.forEach((point, index) => {
    covariance += (xs[index] - meanX) * (point.kg - meanY);
    variance += (xs[index] - meanX) ** 2;
  });
  return (covariance / variance) * 7;
}

/**
 * The weekly change the nutrition goal aims for, in kg (negative to lose). Null when a lose or gain
 * goal has no rate set, because the targets then use a calorie default rather than a weight rate.
 */
export function goalRate(
  goal: NutritionGoal,
  rate: number | null | undefined,
): number | null {
  if (goal === "maintain") return 0;
  if (rate === null || rate === undefined) return null;
  return goal === "lose" ? -rate : rate;
}

/** A weight in kg shown in `unit`, to one decimal. */
export function weightText(kg: number, unit: Unit): string {
  return `${Math.round(displayWeight(kg, unit) * 10) / 10} ${unit}`;
}

/** A signed change in kg shown in `unit`, such as "−1.2 kg" or "+0.4 lb". */
export function changeText(kg: number, unit: Unit): string {
  const value = Math.round(displayWeight(kg, unit) * 10) / 10;
  if (value === 0) return `0 ${unit}`;
  return `${value < 0 ? "−" : "+"}${Math.abs(value)} ${unit}`;
}

/** "Mar 5" for a YYYY-MM-DD key, in the device's language. */
export function shortDate(key: string): string {
  const [year = 0, month = 1, day = 1] = key.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
