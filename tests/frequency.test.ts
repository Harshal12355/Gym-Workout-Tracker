import { describe, expect, it } from "vitest";
import { DAY_MS, bodyPartFrequency } from "../src/domain/frequency";
import type {
  LoggedSet,
  PastSession,
  RoutineExercise,
} from "../src/domain/workout";

const now = 100 * DAY_MS;
const catalog = new Map([
  ["10000", ["glutes", "legs"]],
  ["20000", ["back"]],
]);
const allBodyParts = ["back", "chest", "glutes", "legs"];

function exerciseIn(id: string, catalogId: string): RoutineExercise {
  return {
    id,
    catalogId,
    name: "Exercise",
    order: 0,
    targetSets: 3,
    targetReps: 10,
    restSeconds: 90,
  };
}

function setIn(exerciseId: string, completed = true): LoggedSet {
  return {
    id: `${exerciseId}_${completed}`,
    exerciseId,
    index: 0,
    weightKg: 0,
    reps: 10,
    completed,
    deviceId: "device",
    writerVersion: 0,
  };
}

function workout(
  startedAt: number,
  exercises: RoutineExercise[],
  sets: LoggedSet[],
  status: PastSession["session"]["status"] = "completed",
): PastSession {
  return { session: { status, startedAt }, exercises, sets };
}

function loadsOf(history: PastSession[]) {
  return bodyPartFrequency(history, catalog, allBodyParts, now);
}

describe("body part frequency", () => {
  it("counts one set for each body part of its exercise", () => {
    const loads = loadsOf([
      workout(now - DAY_MS, [exerciseIn("a", "10000")], [setIn("a")]),
    ]);
    expect(loads.find((load) => load.bodyPart === "glutes")).toMatchObject({
      setsLast7Days: 1,
      setsLast30Days: 1,
    });
    expect(loads.find((load) => load.bodyPart === "legs")).toMatchObject({
      setsLast7Days: 1,
      setsLast30Days: 1,
    });
  });

  it("uses exact window boundaries on the session start time", () => {
    const loads = loadsOf([
      workout(now - 7 * DAY_MS, [exerciseIn("a", "10000")], [setIn("a")]),
      workout(now - 30 * DAY_MS, [exerciseIn("b", "10000")], [setIn("b")]),
    ]);
    expect(loads.find((load) => load.bodyPart === "legs")).toMatchObject({
      setsLast7Days: 0,
      setsLast30Days: 1,
      lastTrainedAt: now - 7 * DAY_MS,
    });
  });

  it("ignores discarded sessions and sets that were not completed", () => {
    const loads = loadsOf([
      workout(
        now - DAY_MS,
        [exerciseIn("a", "20000")],
        [setIn("a")],
        "discarded",
      ),
      workout(now - DAY_MS, [exerciseIn("b", "20000")], [setIn("b", false)]),
    ]);
    expect(loads.find((load) => load.bodyPart === "back")).toMatchObject({
      setsLast7Days: 0,
      setsLast30Days: 0,
      lastTrainedAt: null,
    });
  });

  it("ignores exercises whose catalog id is unknown", () => {
    const loads = loadsOf([
      workout(now - DAY_MS, [exerciseIn("a", "99999")], [setIn("a")]),
    ]);
    expect(loads.every((load) => load.setsLast30Days === 0)).toBe(true);
  });

  it("lists untrained body parts with zeros and null, sorted by load then name", () => {
    const loads = loadsOf([
      workout(now - DAY_MS, [exerciseIn("a", "10000")], [setIn("a")]),
      workout(now - 10 * DAY_MS, [exerciseIn("b", "20000")], [setIn("b")]),
    ]);
    expect(loads.map((load) => load.bodyPart)).toEqual([
      "glutes",
      "legs",
      "back",
      "chest",
    ]);
    expect(loads[3]).toEqual({
      bodyPart: "chest",
      setsLast7Days: 0,
      setsLast30Days: 0,
      lastTrainedAt: null,
    });
  });

  it("uses the newest counted session for lastTrainedAt", () => {
    const loads = loadsOf([
      workout(now - 20 * DAY_MS, [exerciseIn("a", "20000")], [setIn("a")]),
      workout(now - 3 * DAY_MS, [exerciseIn("b", "20000")], [setIn("b")]),
      workout(now - 9 * DAY_MS, [exerciseIn("c", "20000")], [setIn("c")]),
    ]);
    expect(loads.find((load) => load.bodyPart === "back")).toMatchObject({
      setsLast7Days: 1,
      setsLast30Days: 3,
      lastTrainedAt: now - 3 * DAY_MS,
    });
  });
});
