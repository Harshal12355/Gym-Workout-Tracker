import { describe, expect, it } from "vitest";
import {
  startSession,
  elapsedSeconds,
  restSecondsRemaining,
  weightInKg,
  displayWeight,
  validateExercise,
  validateSet,
} from "../src/domain/workout";
const exercise = {
  id: "row-1",
  catalogId: "10000",
  name: "Fire Hydrant",
  order: 0,
  targetSets: 3,
  targetReps: 10,
  restSeconds: 90,
};
describe("workout contracts", () => {
  it("freezes targets and names when starting a session", () => {
    const routine = {
      id: "routine",
      name: "Leg day",
      unit: "kg" as const,
      createdAt: 100,
      updatedAt: 100,
    };
    const result = startSession(routine, [exercise], "session", "device", 1000);
    exercise.targetReps = 12;
    routine.name = "Changed";
    expect(result.session.name).toBe("Leg day");
    expect(result.exercises[0].targetReps).toBe(10);
    expect(result.session.startedAt).toBe(1000);
  });
  it("recovers elapsed time including pauses without interval drift", () => {
    expect(
      elapsedSeconds(
        { startedAt: 1000, pausedAt: 61000, pausedMs: 20000, endedAt: null },
        151000,
      ),
    ).toBe(40);
    expect(
      elapsedSeconds(
        { startedAt: 1000, pausedAt: null, pausedMs: 20000, endedAt: 121000 },
        999999,
      ),
    ).toBe(100);
    expect(restSecondsRemaining(91000, 31000)).toBe(60);
    expect(restSecondsRemaining(91000, 200000)).toBe(0);
  });
  it("stores canonical kilograms without rounding on repeated display changes", () => {
    expect(weightInKg(100, "lb")).toBeCloseTo(45.359237, 6);
    expect(displayWeight(45.359237, "lb")).toBe(100);
    expect(weightInKg(20, "kg")).toBe(20);
  });
  it("rejects invalid targets and nonfinite or negative logged values", () => {
    expect(() => validateExercise({ ...exercise, targetSets: 0 })).toThrow();
    expect(() => validateExercise({ ...exercise, targetReps: 1.5 })).toThrow();
    expect(() => validateSet(-1, 10)).toThrow();
    expect(() => validateSet(NaN, 10)).toThrow();
    expect(() => validateSet(10, 1.5)).toThrow();
    expect(() => validateSet(0, 10)).not.toThrow();
  });
});
