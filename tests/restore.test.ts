import { describe, expect, it, vi } from "vitest";
import type { Backup } from "../src/features/settings/backup";
import { parseBackup } from "../src/features/settings/restore";

// restore.ts imports the app's Firebase setup, which needs a browser; only the parser is tested here.
vi.mock("../src/lib/firebase", () => ({
  getDatabase: vi.fn(),
  deviceId: "test-device",
}));

function backup(): Backup {
  return {
    app: "gym-workout-tracker",
    version: 1,
    exportedAt: "2026-01-05T09:00:00.000Z",
    routines: [
      {
        routine: {
          id: "r1",
          name: "Leg day",
          unit: "kg",
          createdAt: 1000,
          updatedAt: 2000,
        },
        exercises: [
          {
            id: "e1",
            catalogId: "c1",
            name: "Squat",
            order: 0,
            targetSets: 3,
            targetReps: 8,
            restSeconds: 90,
            supersetWithNext: false,
          },
        ],
      },
    ],
    sessions: [
      {
        session: {
          id: "s1",
          routineId: "r1",
          name: "Leg day",
          unit: "kg",
          status: "completed",
          startedAt: 5000,
          endedAt: 9000,
          pausedAt: null,
          pausedMs: 0,
          restEndsAt: null,
          deviceId: "d1",
          writerVersion: 2,
        },
        exercises: [
          {
            id: "se1",
            catalogId: "c1",
            name: "Squat",
            order: 0,
            targetSets: 3,
            targetReps: 8,
            restSeconds: 90,
          },
        ],
        sets: [
          {
            id: "se1_0",
            exerciseId: "se1",
            index: 0,
            weightKg: 60.5,
            reps: 8,
            completed: true,
            deviceId: "d1",
            writerVersion: 2,
          },
        ],
      },
    ],
  };
}

function parse(change: (value: Backup) => void): string {
  const value = backup();
  change(value);
  try {
    parseBackup(JSON.stringify(value));
  } catch (error) {
    return (error as Error).message;
  }
  return "";
}

describe("parseBackup", () => {
  it("accepts a backup in the export shape and returns the same data", () => {
    expect(parseBackup(JSON.stringify(backup()))).toEqual(backup());
  });

  it("accepts an in-progress workout so restore can report it as skipped", () => {
    const value = backup();
    Object.assign(value.sessions[0].session, {
      status: "active",
      endedAt: null,
    });
    expect(parseBackup(JSON.stringify(value)).sessions).toHaveLength(1);
  });

  it("rejects text that is not JSON or not an object", () => {
    expect(() => parseBackup("{nope")).toThrow("not valid JSON");
    expect(() => parseBackup("[]")).toThrow("backup: must be an object");
  });

  it("rejects a wrong app id, version or missing lists", () => {
    expect(parse((b) => ((b as { app: string }).app = "other"))).toContain(
      "backup.app",
    );
    expect(parse((b) => ((b as { version: number }).version = 2))).toContain(
      "backup.version",
    );
    expect(
      parse((b) => ((b as { routines: unknown }).routines = {})),
    ).toContain("routines: must be a list");
    expect(parse((b) => Object.assign(b, { extra: 1 }))).toContain(
      "backup.extra",
    );
  });

  it("rejects routine fields outside the rules bounds", () => {
    expect(parse((b) => (b.routines[0].routine.name = " "))).toContain(
      "routines[0].routine.name",
    );
    expect(
      parse((b) => (b.routines[0].routine.name = "x".repeat(161))),
    ).toContain("name");
    expect(
      parse((b) => ((b.routines[0].routine as { unit: string }).unit = "st")),
    ).toContain("unit");
    expect(parse((b) => (b.routines[0].routine.updatedAt = 1))).toContain(
      "updatedAt",
    );
    expect(parse((b) => (b.routines[0].routine.createdAt = -1))).toContain(
      "createdAt",
    );
    expect(parse((b) => b.routines.push(b.routines[0]))).toContain(
      "used twice",
    );
  });

  it("rejects exercise targets outside the rules bounds", () => {
    const at = (key: string, value: unknown) =>
      parse((b) => Object.assign(b.routines[0].exercises[0], { [key]: value }));
    expect(at("targetSets", 21)).toContain("targetSets");
    expect(at("targetSets", 0)).toContain("targetSets");
    expect(at("targetReps", 1001)).toContain("targetReps");
    expect(at("restSeconds", 3601)).toContain("restSeconds");
    expect(at("restSeconds", 1.5)).toContain("restSeconds");
    expect(at("order", 50)).toContain("order");
    expect(at("supersetWithNext", "yes")).toContain("supersetWithNext");
    expect(at("surprise", true)).toContain("not a known field");
  });

  it("rejects empty or oversized exercise lists", () => {
    expect(parse((b) => (b.routines[0].exercises = []))).toContain(
      "at least 1",
    );
    expect(
      parse((b) => {
        const exercise = b.routines[0].exercises[0];
        b.routines[0].exercises = Array.from({ length: 51 }, (_, index) => ({
          ...exercise,
          id: `e${index}`,
        }));
      }),
    ).toContain("at most 50");
  });

  it("rejects inconsistent session fields", () => {
    const at = (key: string, value: unknown) =>
      parse((b) => Object.assign(b.sessions[0].session, { [key]: value }));
    expect(at("status", "restoring")).toContain("status");
    expect(at("endedAt", 1000)).toContain("endedAt");
    expect(at("endedAt", null)).toContain("endedAt");
    expect(at("pausedAt", 6000)).toContain("finished workout");
    expect(at("restEndsAt", 7000)).toContain("finished workout");
    expect(at("writerVersion", -1)).toContain("writerVersion");
    expect(at("deviceId", "")).toContain("deviceId");
    expect(
      parse((b) => b.sessions.push(structuredClone(b.sessions[0]))),
    ).toContain("used twice");
  });

  it("rejects sets that break the id, exercise or range rules", () => {
    const at = (key: string, value: unknown) =>
      parse((b) => Object.assign(b.sessions[0].sets[0], { [key]: value }));
    expect(at("id", "se1_1")).toContain("must be se1_0");
    expect(at("exerciseId", "missing")).toContain("not an exercise");
    expect(at("index", 3)).toContain("index");
    expect(at("weightKg", 2001)).toContain("weightKg");
    expect(at("weightKg", -1)).toContain("weightKg");
    expect(at("reps", 0)).toContain("reps");
    expect(at("reps", 2.5)).toContain("reps");
    expect(at("completed", 1)).toContain("completed");
    expect(
      parse((b) =>
        b.sessions[0].sets.push(structuredClone(b.sessions[0].sets[0])),
      ),
    ).toContain("used twice");
  });

  it("names the first problem with its location", () => {
    expect(parse((b) => (b.sessions[0].sets[0].reps = 0))).toMatch(
      /^sessions\[0\]\.sets\[0\]\.reps: /,
    );
  });

  it("rejects ids that are unsafe as document path segments", () => {
    for (const id of [
      "a/b",
      "__x__",
      ".",
      "..",
      "has space",
      "x".repeat(129),
    ]) {
      expect(parse((b) => (b.routines[0].routine.id = id))).toContain(
        "routine.id",
      );
      expect(parse((b) => (b.routines[0].exercises[0].id = id))).toContain(
        "id",
      );
      expect(parse((b) => (b.sessions[0].session.id = id))).toContain(
        "session.id",
      );
      expect(parse((b) => (b.sessions[0].exercises[0].id = id))).toContain(
        "id",
      );
      expect(parse((b) => (b.sessions[0].sets[0].exerciseId = id))).toContain(
        "exerciseId",
      );
    }
  });

  it("rejects negative zero", () => {
    const text = JSON.stringify(backup());
    expect(() =>
      parseBackup(text.replace('"pausedMs":0', '"pausedMs":-0')),
    ).toThrow("pausedMs");
    expect(() =>
      parseBackup(text.replace('"weightKg":60.5', '"weightKg":-0')),
    ).toThrow("weightKg");
  });

  it("truncates long keys echoed in errors", () => {
    const text = JSON.stringify({ ...backup(), ["k".repeat(500)]: 1 });
    expect(() => parseBackup(text)).toThrow(/^.{0,120}$/);
  });
});

describe("parseBackup nutrition", () => {
  const entry = {
    id: "f1",
    date: "2026-03-05",
    meal: "lunch",
    name: "Oats",
    source: "usda",
    ref: "1",
    grams: 40,
    nutrients: { kcal: 150 },
    createdAt: 1000,
  };
  const recipe = {
    id: "r1",
    name: "Stew",
    ingredients: [{ fdcId: "1", name: "Beef", grams: 300 }],
    servings: 4,
    per100g: { kcal: 120 },
    updatedAt: 1000,
  };
  const settings = {
    sex: "female",
    birthYear: 1990,
    heightCm: 165,
    weightKg: 60,
    activity: "light",
    goal: "maintain",
    rate: null,
    targets: null,
    updatedAt: 1000,
  };
  const withNutrition = (nutrition: unknown) =>
    parseBackup(JSON.stringify({ ...backup(), nutrition }));
  const full = { settings, entries: [entry], recipes: [recipe] };
  it("keeps a valid nutrition section and accepts old backups without one", () => {
    expect(withNutrition(full).nutrition).toEqual(full);
    expect(parseBackup(JSON.stringify(backup())).nutrition).toBeUndefined();
    expect(
      withNutrition({ settings: null, entries: [], recipes: [] }).nutrition,
    ).toEqual({ settings: null, entries: [], recipes: [] });
  });
  it.each([
    ["an invalid entry", { ...full, entries: [{ ...entry, grams: -1 }] }],
    [
      "an entry with an unknown key",
      { ...full, entries: [{ ...entry, x: 1 }] },
    ],
    [
      "an entry id that is a path",
      { ...full, entries: [{ ...entry, id: "a/b" }] },
    ],
    ["a repeated entry id", { ...full, entries: [entry, entry] }],
    ["an invalid recipe", { ...full, recipes: [{ ...recipe, servings: 0 }] }],
    ["invalid settings", { ...full, settings: { ...settings, weightKg: 1 } }],
    [
      "settings for a minor",
      { ...full, settings: { ...settings, birthYear: 2020 } },
    ],
    ["a missing list", { settings: null, entries: [] }],
  ])("rejects %s", (_name, nutrition) => {
    expect(() => withNutrition(nutrition)).toThrow();
  });
});

describe("parseBackup weights", () => {
  const weight = { date: "2026-03-05", kg: 70.5, createdAt: 1, updatedAt: 2 };
  const withWeights = (weights: unknown) =>
    parseBackup(JSON.stringify({ ...backup(), weights }));
  it("keeps valid weights and accepts old backups without any", () => {
    expect(withWeights([weight]).weights).toEqual([weight]);
    expect(withWeights([]).weights).toEqual([]);
    expect(parseBackup(JSON.stringify(backup())).weights).toBeUndefined();
  });
  it.each([
    ["a weight under 20 kg", [{ ...weight, kg: 19 }]],
    ["a weight over 400 kg", [{ ...weight, kg: 401 }]],
    ["an impossible date", [{ ...weight, date: "2026-02-30" }]],
    ["a date that is a path", [{ ...weight, date: "a/b" }]],
    ["an unknown key", [{ ...weight, note: "x" }]],
    ["a repeated date", [weight, weight]],
    ["weights that are not a list", { "2026-03-05": 70 }],
  ])("rejects %s", (_name, weights) => {
    expect(() => withWeights(weights)).toThrow();
  });
});
