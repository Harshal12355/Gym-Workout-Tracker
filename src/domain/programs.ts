import catalog from "../../catalog/exercises.json";
import programData from "../../catalog/programs.json";
import writtenStepData from "../../catalog/written-steps.json";
import { validateExercise, type RoutineExercise } from "./workout";

export interface ProgramExercise {
  catalogId: string;
  sets: number;
  reps: number;
  restSeconds: number;
  supersetWithNext?: boolean;
  /** Extra detail shown with the target, e.g. "20 per side". */
  note?: string;
}

export interface ProgramDay {
  id: string;
  name: string;
  exercises: ProgramExercise[];
}

export interface Program {
  id: string;
  name: string;
  summary: string;
  level: "beginner" | "intermediate";
  focus: string[];
  equipment: "gym" | "planet-fitness" | "dumbbells" | "bodyweight";
  minutes: number;
  days: ProgramDay[];
}

export interface WrittenSteps {
  steps: string[];
  cues: string[];
}

export const programs: Program[] = programData.programs as Program[];

const exerciseNames = new Map(
  catalog.exercises.map((exercise) => [exercise.id, exercise.name]),
);
const steps: Record<string, WrittenSteps> = writtenStepData;

export function findProgram(id: string): Program | undefined {
  return programs.find((program) => program.id === id);
}

/** Written steps for exercises that have no public-domain content, or undefined. */
export function writtenSteps(catalogId: string): WrittenSteps | undefined {
  return steps[catalogId];
}

/** Routine exercises with fresh ids, in program order. Weights are logged per session, so no unit is needed. */
export function programDayToRoutineExercises(
  day: ProgramDay,
): RoutineExercise[] {
  return day.exercises.map((item, order) => {
    const name = exerciseNames.get(item.catalogId);
    if (!name) throw new Error(`Unknown exercise ${item.catalogId}.`);
    const exercise: RoutineExercise = {
      id: crypto.randomUUID(),
      catalogId: item.catalogId,
      name,
      order,
      targetSets: item.sets,
      targetReps: item.reps,
      restSeconds: item.restSeconds,
      ...(item.supersetWithNext ? { supersetWithNext: true } : {}),
    };
    validateExercise(exercise);
    return exercise;
  });
}
