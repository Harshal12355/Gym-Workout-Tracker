import { describe, expect, it } from "vitest";
import type { FoodEntry } from "../src/domain/nutrition";
import {
  changeText,
  dailyTotals,
  dateRange,
  dayNumber,
  goalRate,
  movingAverage,
  nutritionTrend,
  periodChange,
  weeklyRate,
  weightText,
  type WeightPoint,
} from "../src/domain/trends";
import { validateWeightEntry } from "../src/domain/weight";

function food(
  date: string,
  nutrients: FoodEntry["nutrients"],
  id = `${date}-${Math.random()}`,
): FoodEntry {
  return {
    id,
    date,
    meal: "lunch",
    name: "x",
    source: "quick",
    ref: "",
    grams: 0,
    nutrients,
    createdAt: 1,
  };
}

const series = (start: string, values: (number | null)[]): WeightPoint[] =>
  values.flatMap((kg, offset) =>
    kg === null ? [] : [{ date: addDay(start, offset), kg }],
  );
function addDay(start: string, offset: number): string {
  const date = new Date(dayNumber(start) * 86_400_000 + offset * 86_400_000);
  return date.toISOString().slice(0, 10);
}

describe("dailyTotals", () => {
  it("sums each day, sorts by date and lists only days with entries", () => {
    const totals = dailyTotals([
      food("2026-03-06", { kcal: 100, protein_g: 5 }),
      food("2026-03-04", { kcal: 300 }),
      food("2026-03-06", { kcal: 50, protein_g: 1 }),
    ]);
    expect(totals).toEqual([
      {
        date: "2026-03-04",
        kcal: 300,
        protein_g: null,
        carbs_g: null,
        fat_g: null,
      },
      {
        date: "2026-03-06",
        kcal: 150,
        protein_g: 6,
        carbs_g: null,
        fat_g: null,
      },
    ]);
  });
});

describe("dateRange", () => {
  it("ends on the last day and crosses month and year edges", () => {
    expect(dateRange("2026-01-02", 4)).toEqual([
      "2025-12-30",
      "2025-12-31",
      "2026-01-01",
      "2026-01-02",
    ]);
    expect(dateRange("2026-03-05", 1)).toEqual(["2026-03-05"]);
  });
});

describe("nutritionTrend", () => {
  const dates = dateRange("2026-03-07", 7);
  it("averages only logged days and counts them", () => {
    const trend = nutritionTrend(
      [
        food("2026-03-05", {
          kcal: 2000,
          protein_g: 100,
          carbs_g: 200,
          fat_g: 60,
        }),
        food("2026-03-07", {
          kcal: 1000,
          protein_g: 80,
          carbs_g: 100,
          fat_g: 40,
        }),
        food("2026-02-01", { kcal: 9999 }),
      ],
      dates,
    );
    expect(trend.loggedDays).toBe(2);
    expect(trend.avgKcal).toBe(1500);
    expect(trend.avgProtein).toBe(90);
    expect(trend.days).toHaveLength(7);
    expect(trend.days.filter((day) => day.kcal !== null)).toEqual([
      { date: "2026-03-05", kcal: 2000 },
      { date: "2026-03-07", kcal: 1000 },
    ]);
  });
  it("splits macro calories 4/4/9 and sums to 100", () => {
    const trend = nutritionTrend(
      [food("2026-03-07", { kcal: 1, protein_g: 50, carbs_g: 100, fat_g: 20 })],
      dates,
    );
    // 200 + 400 + 180 = 780 kcal of macros.
    expect(trend.split?.protein).toBeCloseTo((200 / 780) * 100);
    expect(trend.split?.carbs).toBeCloseTo((400 / 780) * 100);
    expect(trend.split?.fat).toBeCloseTo((180 / 780) * 100);
    const { protein, carbs, fat } = trend.split ?? {
      protein: 0,
      carbs: 0,
      fat: 0,
    };
    expect(protein + carbs + fat).toBeCloseTo(100);
  });
  it("returns nulls for an empty range, and skips unknown protein in the average", () => {
    const empty = nutritionTrend([], dates);
    expect(empty).toMatchObject({
      loggedDays: 0,
      avgKcal: null,
      avgProtein: null,
      split: null,
    });
    const partial = nutritionTrend(
      [
        food("2026-03-06", { kcal: 100 }),
        food("2026-03-07", { kcal: 100, protein_g: 40 }),
      ],
      dates,
    );
    expect(partial.avgProtein).toBe(40);
    expect(partial.avgKcal).toBe(100);
  });
});

describe("movingAverage", () => {
  it("averages the weights of the last 7 days and skips gaps", () => {
    // Days 0, 1, 2 and 9: by day 9 only the day-9 weight is inside the 7-day window.
    const points = series("2026-03-01", [
      70,
      71,
      72,
      null,
      null,
      null,
      null,
      null,
      null,
      68,
    ]);
    expect(movingAverage(points)).toEqual([70, 70.5, 71, 68]);
  });
  it("drops a weight exactly 7 days old", () => {
    const points = series("2026-03-01", [
      70,
      null,
      null,
      null,
      null,
      null,
      null,
      72,
    ]);
    expect(movingAverage(points)).toEqual([70, 72]);
    const closer = series("2026-03-01", [70, null, null, null, null, null, 72]);
    expect(movingAverage(closer)[1]).toBe(71);
  });
  it("handles no points", () => {
    expect(movingAverage([])).toEqual([]);
  });
});

describe("periodChange", () => {
  it("is last minus first, null with fewer than two", () => {
    expect(periodChange(series("2026-03-01", [70, 69, 68.5]))).toBe(-1.5);
    expect(periodChange(series("2026-03-01", [70]))).toBeNull();
    expect(periodChange([])).toBeNull();
  });
});

describe("weeklyRate", () => {
  it("is about -0.7 kg a week for a steady 0.1 kg a day loss", () => {
    const points = series(
      "2026-03-01",
      Array.from({ length: 21 }, (_, day) => 80 - 0.1 * day),
    );
    expect(weeklyRate(points)).toBeCloseTo(-0.7, 6);
  });
  it("is positive for a gain and near zero when flat", () => {
    const gain = series(
      "2026-03-01",
      Array.from({ length: 15 }, (_, day) => 70 + 0.05 * day),
    );
    expect(weeklyRate(gain)).toBeCloseTo(0.35, 6);
    expect(
      weeklyRate(
        series(
          "2026-03-01",
          [70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70],
        ),
      ),
    ).toBeCloseTo(0, 9);
  });
  it("uses a line through noisy points, not the endpoints", () => {
    // Endpoints alone would say 0; the middle dips and the line slopes slightly down.
    const noisy = series(
      "2026-03-01",
      [70, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 70],
    );
    expect(Math.abs(weeklyRate(noisy) ?? 99)).toBeLessThan(0.1);
  });
  it("ignores weights older than 28 days", () => {
    const old = series("2026-01-01", [100]);
    const recent = series(
      "2026-03-01",
      Array.from({ length: 15 }, (_, day) => 70 - 0.1 * day),
    );
    expect(weeklyRate([...old, ...recent])).toBeCloseTo(-0.7, 6);
  });
  it("needs 3 weights spanning 14 days", () => {
    expect(weeklyRate([])).toBeNull();
    expect(weeklyRate(series("2026-03-01", [70, 69]))).toBeNull();
    expect(
      weeklyRate(series("2026-03-01", [70, 69.5, 69, 68.5, 68, 67.5, 67])),
    ).toBeNull();
    expect(
      weeklyRate(
        series("2026-03-01", [
          70,
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          69,
        ]),
      ),
    ).toBeNull();
  });
});

describe("goalRate", () => {
  it("is signed kg per week, zero for maintain and null without a rate", () => {
    expect(goalRate("lose", 0.5)).toBe(-0.5);
    expect(goalRate("gain", 0.25)).toBe(0.25);
    expect(goalRate("maintain", 0.5)).toBe(0);
    expect(goalRate("lose", null)).toBeNull();
    expect(goalRate("gain", undefined)).toBeNull();
  });
});

describe("weight text", () => {
  it("shows kg as stored and converts to pounds", () => {
    expect(weightText(69.5, "kg")).toBe("69.5 kg");
    expect(weightText(70, "lb")).toBe("154.3 lb");
  });
  it("signs changes in the chosen unit", () => {
    expect(changeText(-1.2, "kg")).toBe("−1.2 kg");
    expect(changeText(0.5, "kg")).toBe("+0.5 kg");
    expect(changeText(-1, "lb")).toBe("−2.2 lb");
    expect(changeText(0.01, "kg")).toBe("0 kg");
  });
});

describe("validateWeightEntry", () => {
  const entry = { date: "2026-03-05", kg: 70, createdAt: 1, updatedAt: 1 };
  it("accepts the bounds and rejects outside them", () => {
    expect(() => validateWeightEntry({ ...entry, kg: 20 })).not.toThrow();
    expect(() => validateWeightEntry({ ...entry, kg: 400 })).not.toThrow();
    expect(() => validateWeightEntry({ ...entry, kg: 19.9 })).toThrow(
      /20 to 400/,
    );
    expect(() => validateWeightEntry({ ...entry, kg: 400.1 })).toThrow();
    expect(() => validateWeightEntry({ ...entry, kg: Number.NaN })).toThrow();
  });
  it("rejects an impossible date and a backwards update time", () => {
    expect(() =>
      validateWeightEntry({ ...entry, date: "2026-02-31" }),
    ).toThrow();
    expect(() => validateWeightEntry({ ...entry, updatedAt: 0 })).toThrow();
  });
});
