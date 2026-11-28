import { describe, expect, it } from "vitest";
import {
  startSession,
  elapsedSeconds,
  restSecondsRemaining,
  weightInKg,
  displayWeight,
  validateExercise,
  validateSet,
  supersetGroups,
  normalizeSupersets,
  previousSessionCandidates,
  previousSetsByCatalog,
  suggestNextWeight,
  type LoggedSet,
  type PastSession,
  type RoutineExercise,
  type Session,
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

function sessionAt(
  id: string,
  startedAt: number,
  status: Session["status"] = "completed",
): Session {
  return {
    id,
    routineId: "routine",
    name: "Leg day",
    unit: "kg",
    status,
    startedAt,
    endedAt: null,
    pausedAt: null,
    pausedMs: 0,
    restEndsAt: null,
    deviceId: "device",
    writerVersion: 0,
  };
}
function exerciseIn(id: string, catalogId: string, order = 0): RoutineExercise {
  return {
    id,
    catalogId,
    name: "Fire Hydrant",
    order,
    targetSets: 3,
    targetReps: 10,
    restSeconds: 90,
  };
}
function setIn(
  exerciseId: string,
  index: number,
  reps: number,
  completed = true,
): LoggedSet {
  return {
    id: `${exerciseId}_${index}`,
    exerciseId,
    index,
    weightKg: 20,
    reps,
    completed,
    deviceId: "device",
    writerVersion: 0,
  };
}
function pastWorkout(
  session: Session,
  exercises: RoutineExercise[],
  sets: LoggedSet[],
): PastSession {
  return { session, exercises, sets };
}
describe("previous set values", () => {
  it("picks the newest completed session that has completed sets", () => {
    const older = pastWorkout(
      sessionAt("older", 100),
      [exerciseIn("a", "10000")],
      [setIn("a", 0, 8)],
    );
    const newer = pastWorkout(
      sessionAt("newer", 200),
      [exerciseIn("b", "10000")],
      [setIn("b", 0, 12)],
    );
    const found = previousSetsByCatalog([older, newer], ["10000"]);
    expect(found.get("10000")?.map((set) => set.reps)).toEqual([12]);
  });
  it("ignores discarded and active sessions", () => {
    const discarded = pastWorkout(
      sessionAt("discarded", 300, "discarded"),
      [exerciseIn("a", "10000")],
      [setIn("a", 0, 15)],
    );
    const active = pastWorkout(
      sessionAt("active", 400, "active"),
      [exerciseIn("b", "10000")],
      [setIn("b", 0, 14)],
    );
    const completed = pastWorkout(
      sessionAt("completed", 100),
      [exerciseIn("c", "10000")],
      [setIn("c", 0, 9)],
    );
    const found = previousSetsByCatalog(
      [discarded, active, completed],
      ["10000"],
    );
    expect(found.get("10000")?.map((set) => set.reps)).toEqual([9]);
  });
  it("skips an exercise whose sets were never completed and uses an older session", () => {
    const newerUnfinished = pastWorkout(
      sessionAt("newer", 200),
      [exerciseIn("a", "10000")],
      [setIn("a", 0, 12, false)],
    );
    const older = pastWorkout(
      sessionAt("older", 100),
      [exerciseIn("b", "10000")],
      [setIn("b", 0, 8)],
    );
    const found = previousSetsByCatalog([newerUnfinished, older], ["10000"]);
    expect(found.get("10000")?.map((set) => set.reps)).toEqual([8]);
  });
  it("matches by catalog id across different session exercise ids", () => {
    const past = pastWorkout(
      sessionAt("past", 100),
      [exerciseIn("row-from-old-routine", "10000")],
      [setIn("row-from-old-routine", 0, 11)],
    );
    const found = previousSetsByCatalog([past], ["10000", "20000"]);
    expect(found.has("10000")).toBe(true);
    expect(found.has("20000")).toBe(false);
  });
  it("returns the completed sets sorted by index", () => {
    const past = pastWorkout(
      sessionAt("past", 100),
      [exerciseIn("a", "10000")],
      [setIn("a", 2, 3), setIn("a", 0, 1), setIn("a", 1, 2)],
    );
    const sets = previousSetsByCatalog([past], ["10000"]).get("10000");
    expect(sets?.map((set) => set.index)).toEqual([0, 1, 2]);
  });
  it("lists only completed sessions before the current one, newest first, up to the limit", () => {
    const current = sessionAt("current", 500);
    const sessions = [
      sessionAt("older", 100),
      sessionAt("current", 500),
      sessionAt("later", 600),
      sessionAt("discarded", 200, "discarded"),
      sessionAt("newer", 400),
      sessionAt("active", 300, "active"),
    ];
    expect(
      previousSessionCandidates(sessions, current).map((row) => row.id),
    ).toEqual(["newer", "older"]);
    expect(
      previousSessionCandidates(sessions, current, 1).map((row) => row.id),
    ).toEqual(["newer"]);
  });
});
describe("supersets", () => {
  const row = (id: string, order: number, link?: boolean): RoutineExercise => ({
    ...exercise,
    id,
    order,
    supersetWithNext: link,
  });
  const ids = (groups: RoutineExercise[][]) =>
    groups.map((group) => group.map((item) => item.id));
  it("groups consecutive linked exercises and keeps singles alone", () => {
    expect(supersetGroups([])).toEqual([]);
    expect(ids(supersetGroups([row("a", 0), row("b", 1, false)]))).toEqual([
      ["a"],
      ["b"],
    ]);
    expect(ids(supersetGroups([row("a", 0, true), row("b", 1)]))).toEqual([
      ["a", "b"],
    ]);
    expect(
      ids(
        supersetGroups([
          row("a", 0, true),
          row("b", 1),
          row("c", 2, true),
          row("d", 3, true),
          row("e", 4),
        ]),
      ),
    ).toEqual([
      ["a", "b"],
      ["c", "d", "e"],
    ]);
  });
  it("sorts by order and ends a group at a trailing flag", () => {
    expect(ids(supersetGroups([row("b", 1, true), row("a", 0, true)]))).toEqual(
      [["a", "b"]],
    );
  });
  it("clears only the last exercise's link when normalising", () => {
    const rows = [row("a", 0, true), row("b", 1, true)];
    const normal = normalizeSupersets(rows);
    expect(normal.map((item) => item.supersetWithNext)).toEqual([true, false]);
    expect(rows[1].supersetWithNext).toBe(true);
    const unflagged = [row("a", 0), row("b", 1)];
    expect(normalizeSupersets(unflagged)).toEqual(unflagged);
    expect("supersetWithNext" in normalizeSupersets([exercise])[0]).toBe(false);
  });
});

describe("progression hint", () => {
  const lastTime = (weightKg: number, reps: number[]): LoggedSet[] =>
    reps.map((count, index) => ({ ...setIn("a", index, count), weightKg }));
  const target = { targetSets: 2, targetReps: 10 };
  it("has no suggestion without previous sets or for bodyweight", () => {
    expect(suggestNextWeight([], target, "kg")).toBeUndefined();
    expect(
      suggestNextWeight(lastTime(0, [10, 10]), target, "kg"),
    ).toBeUndefined();
  });
  it("adds 2.5 kg when every set reached the target", () => {
    expect(suggestNextWeight(lastTime(40, [10, 12]), target, "kg")).toEqual({
      weightKg: 42.5,
      reason: "increase",
    });
  });
  it("repeats the heaviest weight when any set fell short", () => {
    expect(suggestNextWeight(lastTime(40, [10, 8]), target, "kg")).toEqual({
      weightKg: 40,
      reason: "repeat",
    });
  });
  it("adds 5 lb in a pound routine and displays exactly", () => {
    const result = suggestNextWeight(
      lastTime(weightInKg(100, "lb"), [10, 10]),
      target,
      "lb",
    );
    expect(result?.reason).toBe("increase");
    expect(displayWeight(result?.weightKg ?? 0, "lb")).toBe(105);
  });
  it("rounds kilogram suggestions to the nearest 0.5 kg", () => {
    expect(suggestNextWeight(lastTime(61.2, [10, 10]), target, "kg")).toEqual({
      weightKg: 63.5,
      reason: "increase",
    });
  });
  it("ignores lighter warm-up sets", () => {
    const previous = [
      { ...setIn("a", 0, 5), weightKg: 20 },
      { ...setIn("a", 1, 10), weightKg: 50 },
      { ...setIn("a", 2, 10), weightKg: 50 },
    ];
    expect(suggestNextWeight(previous, target, "kg")).toEqual({
      weightKg: 52.5,
      reason: "increase",
    });
  });
  it("repeats when fewer working sets than the target were logged", () => {
    expect(suggestNextWeight(lastTime(40, [12]), target, "kg")).toEqual({
      weightKg: 40,
      reason: "repeat",
    });
  });
});
