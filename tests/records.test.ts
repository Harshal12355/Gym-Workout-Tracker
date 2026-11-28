import { describe, expect, it } from "vitest";
import { oneRepMaxHistory, personalRecords } from "../src/domain/records";
import type {
  LoggedSet,
  PastSession,
  RoutineExercise,
  Session,
} from "../src/domain/workout";

function sessionAt(
  startedAt: number,
  status: Session["status"] = "completed",
): PastSession["session"] {
  return { status, startedAt };
}

function exerciseIn(
  id: string,
  catalogId: string,
  name = "Fire Hydrant",
  order = 0,
): RoutineExercise {
  return {
    id,
    catalogId,
    name,
    order,
    targetSets: 3,
    targetReps: 10,
    restSeconds: 90,
  };
}

function setIn(
  exerciseId: string,
  index: number,
  weightKg: number,
  reps: number,
  completed = true,
): LoggedSet {
  return {
    id: `${exerciseId}_${index}`,
    exerciseId,
    index,
    weightKg,
    reps,
    completed,
    deviceId: "device",
    writerVersion: 0,
  };
}

function workout(
  session: PastSession["session"],
  exercises: RoutineExercise[],
  sets: LoggedSet[],
): PastSession {
  return { session, exercises, sets };
}

describe("personal records", () => {
  it("ignores discarded and active sessions and sets that were not completed", () => {
    const records = personalRecords([
      workout(
        sessionAt(300, "discarded"),
        [exerciseIn("a", "10000")],
        [setIn("a", 0, 200, 1)],
      ),
      workout(
        sessionAt(400, "active"),
        [exerciseIn("b", "10000")],
        [setIn("b", 0, 200, 1)],
      ),
      workout(
        sessionAt(200),
        [exerciseIn("c", "10000")],
        [setIn("c", 0, 150, 1, false)],
      ),
      workout(
        sessionAt(100),
        [exerciseIn("d", "10000")],
        [setIn("d", 0, 50, 5)],
      ),
    ]);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      maxWeightKg: 50,
      sessionCount: 1,
      lastPerformedAt: 100,
    });
  });

  it("takes the max weight and the best estimated one-rep max over sets", () => {
    const [record] = personalRecords([
      workout(
        sessionAt(100),
        [exerciseIn("a", "10000")],
        [setIn("a", 0, 50, 5), setIn("a", 1, 60, 3), setIn("a", 2, 40, 10)],
      ),
    ]);
    expect(record.maxWeightKg).toBe(60);
    expect(record.bestOneRepMaxKg).toBeCloseTo(66, 6);
  });

  it("uses the weight itself as the one-rep max for a single repetition", () => {
    const [record] = personalRecords([
      workout(
        sessionAt(100),
        [exerciseIn("a", "10000")],
        [setIn("a", 0, 80, 1), setIn("a", 1, 70, 2)],
      ),
    ]);
    expect(record.bestOneRepMaxKg).toBe(80);
  });

  it("takes session volume per session and sums duplicate rows in one session", () => {
    const records = personalRecords([
      workout(
        sessionAt(100),
        [exerciseIn("a", "10000")],
        [setIn("a", 0, 20, 10)],
      ),
      workout(
        sessionAt(200),
        [
          exerciseIn("b", "10000", "Fire Hydrant", 0),
          exerciseIn("c", "10000", "Fire Hydrant", 1),
        ],
        [setIn("b", 0, 50, 5), setIn("c", 0, 60, 3)],
      ),
    ]);
    expect(records[0].bestSessionVolumeKg).toBe(430);
    expect(records[0].sessionCount).toBe(2);
  });

  it("counts a session once even when an exercise is listed twice", () => {
    const [record] = personalRecords([
      workout(
        sessionAt(100),
        [
          exerciseIn("b", "10000", "Fire Hydrant", 0),
          exerciseIn("c", "10000", "Fire Hydrant", 1),
        ],
        [setIn("b", 0, 20, 5), setIn("c", 0, 20, 5)],
      ),
    ]);
    expect(record.sessionCount).toBe(1);
    expect(record.bestSessionVolumeKg).toBe(200);
  });

  it("uses the newest session for the name and the last performed time", () => {
    const records = personalRecords([
      workout(
        sessionAt(300),
        [exerciseIn("b", "10000", "Renamed Hydrant")],
        [setIn("b", 0, 20, 5)],
      ),
      workout(
        sessionAt(100),
        [exerciseIn("a", "10000", "Fire Hydrant")],
        [setIn("a", 0, 20, 5)],
      ),
    ]);
    expect(records[0]).toMatchObject({
      name: "Renamed Hydrant",
      sessionCount: 2,
      lastPerformedAt: 300,
    });
  });

  it("omits exercises without completed sets", () => {
    const records = personalRecords([
      workout(
        sessionAt(100),
        [exerciseIn("a", "10000"), exerciseIn("b", "20000", "Glute Bridge", 1)],
        [setIn("a", 0, 20, 5), setIn("b", 0, 30, 5, false)],
      ),
    ]);
    expect(records.map((record) => record.catalogId)).toEqual(["10000"]);
  });

  it("sorts by last performed time, newest first, then by name", () => {
    const records = personalRecords([
      workout(
        sessionAt(100),
        [
          exerciseIn("a", "10000", "Zercher Squat"),
          exerciseIn("b", "20000", "Abs Crunch", 1),
        ],
        [setIn("a", 0, 20, 5), setIn("b", 0, 20, 5)],
      ),
      workout(
        sessionAt(200),
        [exerciseIn("c", "30000", "Row")],
        [setIn("c", 0, 20, 5)],
      ),
    ]);
    expect(records.map((record) => record.name)).toEqual([
      "Row",
      "Abs Crunch",
      "Zercher Squat",
    ]);
  });

  it("accepts bodyweight sets as zero weight", () => {
    const [record] = personalRecords([
      workout(
        sessionAt(100),
        [exerciseIn("a", "10000")],
        [setIn("a", 0, 0, 12)],
      ),
    ]);
    expect(record).toMatchObject({
      maxWeightKg: 0,
      bestOneRepMaxKg: 0,
      bestSessionVolumeKg: 0,
    });
  });
});

describe("one-rep max history", () => {
  it("orders one point per session by start time", () => {
    const points = oneRepMaxHistory(
      [
        workout(
          sessionAt(300),
          [exerciseIn("c", "10000")],
          [setIn("c", 0, 70, 5)],
        ),
        workout(
          sessionAt(100),
          [exerciseIn("a", "10000")],
          [setIn("a", 0, 50, 5)],
        ),
      ],
      "10000",
    );
    expect(points.map((point) => point.startedAt)).toEqual([100, 300]);
    expect(points[0].bestOneRepMaxKg).toBeCloseTo(58.333, 3);
    expect(points[1].bestOneRepMaxKg).toBeCloseTo(81.667, 3);
  });

  it("keeps the best estimated one-rep max among a session's sets", () => {
    const [point] = oneRepMaxHistory(
      [
        workout(
          sessionAt(100),
          [exerciseIn("a", "10000")],
          [setIn("a", 0, 50, 5), setIn("a", 1, 60, 3), setIn("a", 2, 40, 10)],
        ),
      ],
      "10000",
    );
    expect(point.bestOneRepMaxKg).toBeCloseTo(66, 6);
  });

  it("ignores discarded sessions and uncompleted sets", () => {
    const points = oneRepMaxHistory(
      [
        workout(
          sessionAt(100, "discarded"),
          [exerciseIn("a", "10000")],
          [setIn("a", 0, 200, 1)],
        ),
        workout(
          sessionAt(200),
          [exerciseIn("b", "10000")],
          [setIn("b", 0, 150, 1, false)],
        ),
        workout(
          sessionAt(300),
          [exerciseIn("c", "10000")],
          [setIn("c", 0, 50, 5)],
        ),
      ],
      "10000",
    );
    expect(points).toEqual([
      { startedAt: 300, bestOneRepMaxKg: 50 * (1 + 5 / 30) },
    ]);
  });

  it("merges duplicate rows for one exercise in a session and skips other exercises", () => {
    const [point] = oneRepMaxHistory(
      [
        workout(
          sessionAt(100),
          [
            exerciseIn("b", "10000", "Fire Hydrant", 0),
            exerciseIn("c", "10000", "Fire Hydrant", 1),
            exerciseIn("d", "20000", "Glute Bridge", 2),
          ],
          [setIn("b", 0, 50, 5), setIn("c", 0, 60, 3), setIn("d", 0, 500, 1)],
        ),
      ],
      "10000",
    );
    expect(point.bestOneRepMaxKg).toBeCloseTo(66, 6);
    expect(
      oneRepMaxHistory(
        [
          workout(
            sessionAt(100),
            [exerciseIn("b", "10000", "Fire Hydrant", 0)],
            [setIn("b", 0, 50, 5)],
          ),
        ],
        "20000",
      ),
    ).toEqual([]);
  });

  it("is empty for an unknown catalog id", () => {
    expect(
      oneRepMaxHistory(
        [
          workout(
            sessionAt(100),
            [exerciseIn("a", "10000")],
            [setIn("a", 0, 50, 5)],
          ),
        ],
        "99999",
      ),
    ).toEqual([]);
  });
});
