import { describe, expect, it } from "vitest";
import catalog from "../catalog/exercises.json";
import contentMap from "../catalog/exercise-content-map.json";
import programFile from "../catalog/programs.json";
import {
  findProgram,
  programDayToRoutineExercises,
  programs,
  writtenSteps,
} from "../src/domain/programs";

const byId = new Map(
  catalog.exercises.map((exercise) => [exercise.id, exercise]),
);
const mapped = new Set(Object.keys(contentMap));
const items = programs.flatMap((program) =>
  program.days.flatMap((day) =>
    day.exercises.map((exercise) => ({ program, day, exercise })),
  ),
);

describe("programs", () => {
  it("has a version and the expected shape", () => {
    expect(programFile.version).toBe(1);
    expect(programs.length).toBeGreaterThanOrEqual(13);
    for (const program of programs) {
      expect(program.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(program.name.trim()).not.toBe("");
      expect(["beginner", "intermediate"]).toContain(program.level);
      expect(["gym", "planet-fitness", "dumbbells", "bodyweight"]).toContain(
        program.equipment,
      );
      expect(program.focus.length).toBeGreaterThan(0);
      expect(program.minutes).toBeGreaterThan(0);
      expect(program.days.length).toBeGreaterThan(0);
      for (const day of program.days) {
        expect(day.exercises.length).toBeGreaterThanOrEqual(4);
        expect(day.exercises.length).toBeLessThanOrEqual(7);
      }
    }
  });

  it("keeps ids unique and summaries short", () => {
    expect(new Set(programs.map((program) => program.id)).size).toBe(
      programs.length,
    );
    for (const program of programs) {
      expect(program.summary.length).toBeLessThanOrEqual(140);
      expect(new Set(program.days.map((day) => day.id)).size).toBe(
        program.days.length,
      );
    }
  });

  it("uses only catalog exercises", () => {
    expect(
      items.filter(({ exercise }) => !byId.has(exercise.catalogId)),
    ).toEqual([]);
  });

  it("gives every exercise mapped content or written steps", () => {
    const missing = items.filter(
      ({ exercise }) =>
        !mapped.has(exercise.catalogId) && !writtenSteps(exercise.catalogId),
    );
    expect(missing).toEqual([]);
  });

  it("writes 3-5 steps and 1-2 cues for each unmapped exercise", () => {
    const unmapped = new Set(
      items
        .map(({ exercise }) => exercise.catalogId)
        .filter((id) => !mapped.has(id)),
    );
    for (const id of unmapped) {
      const written = writtenSteps(id);
      expect(written?.steps.length).toBeGreaterThanOrEqual(3);
      expect(written?.steps.length).toBeLessThanOrEqual(5);
      expect(written?.cues.length).toBeGreaterThanOrEqual(1);
      expect(written?.cues.length).toBeLessThanOrEqual(2);
    }
  });

  it("never repeats an exercise within a day", () => {
    for (const program of programs)
      for (const day of program.days) {
        const ids = day.exercises.map((exercise) => exercise.catalogId);
        expect(new Set(ids).size).toBe(ids.length);
      }
  });

  it("gives every superset a following partner", () => {
    for (const program of programs)
      for (const day of program.days)
        day.exercises.forEach((exercise, index) => {
          if (exercise.supersetWithNext)
            expect(index).toBeLessThan(day.exercises.length - 1);
        });
  });

  it("states minutes at or above the work-plus-rest estimate", () => {
    for (const program of programs) {
      const estimates = program.days.map((day) =>
        day.exercises.reduce(
          (total, item) => total + (item.sets * (45 + item.restSeconds)) / 60,
          0,
        ),
      );
      const average = estimates.reduce((a, b) => a + b) / estimates.length;
      expect(program.minutes).toBeGreaterThanOrEqual(average);
    }
  });

  it("keeps Planet Fitness programs free of barbells and racks", () => {
    const planetFitness = programs.filter(
      (program) => program.equipment === "planet-fitness",
    );
    expect(planetFitness.length).toBe(2);
    for (const { exercise } of items.filter(
      ({ program }) => program.equipment === "planet-fitness",
    )) {
      const found = byId.get(exercise.catalogId);
      const equipment = [
        ...(found?.mainEquipment ?? []),
        ...(found?.supportEquipment ?? []),
      ];
      expect(equipment.map((item) => item.toLowerCase())).not.toContain(
        "barbell",
      );
      expect(equipment.map((item) => item.toLowerCase())).not.toContain("rack");
    }
  });

  it("builds routine exercises with fresh ids, catalog names and order", () => {
    const day = findProgram("arms")?.days[0];
    if (!day) throw new Error("arms program missing");
    const first = programDayToRoutineExercises(day);
    const second = programDayToRoutineExercises(day);
    expect(first.map((exercise) => exercise.order)).toEqual([0, 1, 2, 3, 4]);
    expect(first[0].name).toBe(byId.get(day.exercises[0].catalogId)?.name);
    expect(first[1].supersetWithNext).toBe(true);
    expect(first[0].id).not.toBe(second[0].id);
  });
});
