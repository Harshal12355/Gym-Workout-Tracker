import { describe, expect, it, vi } from "vitest";
import catalog from "../catalog/exercises.json";
import { findCatalogExercise } from "../src/domain/exerciseContent";
import { findProgram, programs } from "../src/domain/programs";
import {
  filterPrograms,
  fitsEquipment,
  howItWorks,
  matchesFocus,
  planName,
  planRoutineId,
  restText,
  swapFor,
} from "../src/features/plans/plans";
import { hasEquipmentFor } from "../src/features/settings/profile";

// plans.ts imports the profile helpers, which import the browser-only Firebase setup.
vi.mock("../src/lib/firebase", () => ({ getDatabase: vi.fn() }));

const program = (id: string) => {
  const found = findProgram(id);
  if (!found) throw new Error(`Missing program ${id}`);
  return found;
};

describe("swapFor", () => {
  const squat = findCatalogExercise("10436")!;

  it("shows nothing when the equipment already fits", () => {
    expect(swapFor(squat, ["barbell"])).toBeUndefined();
    expect(swapFor(squat, [])).toBeUndefined();
  });

  it("offers a same-body-part exercise the owned equipment can do", () => {
    const swap = swapFor(squat, ["dumbbell"]);
    expect(swap).toBeDefined();
    expect(swap!.id).not.toBe(squat.id);
    expect(swap!.bodyParts[0]).toBe(squat.bodyParts[0]);
    expect(hasEquipmentFor(swap!.mainEquipment, ["dumbbell"])).toBe(true);
  });

  it("is deterministic", () => {
    expect(swapFor(squat, ["dumbbell"])).toEqual(swapFor(squat, ["dumbbell"]));
  });

  it("never offers an unrelated move for the same body part", () => {
    const named = (name: string) => {
      const found = catalog.exercises.find((item) => item.name === name);
      if (!found) throw new Error(`Missing exercise ${name}`);
      return found;
    };
    const unrelated = /Leg Curl|Arnold Press|Bent-over Row|Tuck Crunch/;
    for (const name of [
      "Leg Press · Machine",
      "Leg Extension · Machine",
      "Face Pull · Cable",
      "Lat Pulldown · Cable",
      "Crunch · Machine",
    ])
      expect(swapFor(named(name), ["dumbbell"])?.name ?? "").not.toMatch(
        unrelated,
      );
  });

  it("still maps a barbell bench press to a dumbbell bench press", () => {
    const bench = findCatalogExercise("10079")!;
    expect(swapFor(bench, ["dumbbell"])?.name).toBe("Bench Press · Dumbbell");
  });

  it("shows nothing when no other exercise fits", () => {
    const rare = {
      id: "x",
      name: "Rare",
      bodyParts: ["nowhere"],
      mainEquipment: ["Plate"],
      supportEquipment: [],
    };
    expect(swapFor(rare, ["dumbbell"])).toBeUndefined();
  });
});

describe("plan filters", () => {
  it("matches focus areas", () => {
    expect(matchesFocus(program("chest"), "Chest")).toBe(true);
    expect(matchesFocus(program("chest"), "Legs")).toBe(false);
    expect(matchesFocus(program("abs"), "Abs")).toBe(true);
    expect(matchesFocus(program("legs-and-glutes"), "Lower")).toBe(true);
    expect(matchesFocus(program("legs-and-glutes"), "Upper")).toBe(false);
    expect(matchesFocus(program("full-body"), "Full body")).toBe(true);
    expect(matchesFocus(program("chest"), "Full body")).toBe(false);
    expect(programs.every((item) => matchesFocus(item, "All"))).toBe(true);
  });

  it("keeps every program when no equipment filter applies", () => {
    expect(filterPrograms(programs, "All", undefined)).toEqual(programs);
    expect(filterPrograms(programs, "All", [])).toEqual(programs);
  });

  it("drops programs the owned equipment cannot do", () => {
    expect(fitsEquipment(program("5x5-strength-a"), ["dumbbell"])).toBe(false);
    const all = [
      ...new Set(
        programs.flatMap((item) =>
          item.days.flatMap((day) =>
            day.exercises.flatMap(
              (e) => findCatalogExercise(e.catalogId)!.mainEquipment,
            ),
          ),
        ),
      ),
    ];
    expect(fitsEquipment(program("5x5-strength-a"), all)).toBe(true);
    expect(filterPrograms(programs, "All", ["dumbbell"]).length).toBeLessThan(
      programs.length,
    );
  });

  it("combines focus and equipment", () => {
    const owned = ["dumbbell"];
    for (const item of filterPrograms(programs, "Chest", owned)) {
      expect(matchesFocus(item, "Chest")).toBe(true);
      expect(fitsEquipment(item, owned)).toBe(true);
    }
  });
});

describe("plan sessions", () => {
  it("names the routine id and session after program and day", () => {
    const p = program("5x5-strength-a");
    expect(planRoutineId(p, p.days[0])).toBe("plan:5x5-strength-a:a");
    expect(planName(p, p.days[0])).toBe("5×5 Strength A — Day A");
  });

  it("keeps the id and name inside the Firestore limits for every program", () => {
    for (const p of programs)
      for (const day of p.days) {
        expect(planRoutineId(p, day).length).toBeLessThanOrEqual(128);
        expect(planName(p, day).length).toBeLessThanOrEqual(160);
      }
  });

  it("explains the rotation", () => {
    expect(howItWorks(program("5x5-strength-a"))).toBe(
      "Do Day A, rest a day, then repeat.",
    );
    expect(howItWorks(program("upper-lower"))).toBe(
      "Do Upper, rest a day, then Lower, rest a day, then repeat.",
    );
  });

  it("formats rest", () => {
    expect(restText(45)).toBe("45 s");
    expect(restText(180)).toBe("3 min");
    expect(restText(90)).toBe("1 min 30 s");
  });
});
