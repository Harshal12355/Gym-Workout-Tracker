import { describe, expect, it, vi } from "vitest";
import catalog from "../catalog/exercises.json";
import {
  allEquipment,
  hasEquipmentFor,
  isGoal,
  parseProfile,
} from "../src/features/settings/profile";

// profile.ts imports the app's Firebase setup, which needs a browser; only pure helpers are tested here.
vi.mock("../src/lib/firebase", () => ({ getDatabase: vi.fn() }));

describe("allEquipment", () => {
  it("is non-empty, unique and sorted", () => {
    expect(allEquipment.length).toBeGreaterThan(0);
    expect(new Set(allEquipment).size).toBe(allEquipment.length);
    expect([...allEquipment].sort((a, b) => a.localeCompare(b))).toEqual(
      allEquipment,
    );
  });

  it("lists main equipment only, not support equipment", () => {
    const expected = new Set(
      catalog.exercises.flatMap((exercise) => exercise.mainEquipment),
    );
    expect(new Set(allEquipment)).toEqual(expected);
    expect(allEquipment).not.toContain("Flat Bench");
  });
});

describe("hasEquipmentFor", () => {
  it("accepts an exercise whose main equipment is owned", () => {
    expect(hasEquipmentFor(["barbell"], ["barbell", "Flat Bench"])).toBe(true);
  });

  it("rejects an exercise whose main equipment is not owned", () => {
    expect(hasEquipmentFor(["Cable Machine"], ["barbell"])).toBe(false);
  });

  it("shows every exercise when no equipment is selected", () => {
    expect(hasEquipmentFor(["Cable Machine"], [])).toBe(true);
  });

  it("always shows exercises with no main equipment", () => {
    expect(hasEquipmentFor([], ["barbell"])).toBe(true);
    expect(hasEquipmentFor([], [])).toBe(true);
  });
});

describe("isGoal", () => {
  it("recognises only known goals", () => {
    expect(isGoal("strength")).toBe(true);
    expect(isGoal("toString")).toBe(false);
    expect(isGoal(undefined)).toBe(false);
  });
});

describe("parseProfile", () => {
  it("falls back to no equipment and general when the document is missing", () => {
    expect(parseProfile(undefined)).toEqual({ equipment: [], goal: "general" });
  });

  it("keeps valid string equipment and a known goal", () => {
    expect(
      parseProfile({ equipment: ["barbell", "dumbbell"], goal: "strength" }),
    ).toEqual({ equipment: ["barbell", "dumbbell"], goal: "strength" });
  });

  it("drops non-string equipment items", () => {
    expect(
      parseProfile({
        equipment: ["barbell", 3, null, { x: 1 }],
        goal: "general",
      }).equipment,
    ).toEqual(["barbell"]);
  });

  it("replaces an unknown goal with general", () => {
    expect(parseProfile({ equipment: [], goal: "bulk" }).goal).toBe("general");
  });

  it("treats missing fields as empty equipment and general goal", () => {
    expect(parseProfile({})).toEqual({ equipment: [], goal: "general" });
  });

  it("treats a non-array equipment field as empty", () => {
    expect(parseProfile({ equipment: "barbell", goal: "endurance" })).toEqual({
      equipment: [],
      goal: "endurance",
    });
  });
});
