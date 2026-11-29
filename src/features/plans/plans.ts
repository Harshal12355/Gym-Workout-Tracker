import catalog from "../../../catalog/exercises.json";
import { findCatalogExercise } from "../../domain/exerciseContent";
import type { Program, ProgramDay } from "../../domain/programs";
import type { Exercise, Routine, Unit } from "../../domain/workout";
import { hasEquipmentFor } from "../settings/profile";

export const focusFilters = [
  "All",
  "Full body",
  "Upper",
  "Lower",
  "Chest",
  "Back",
  "Shoulders",
  "Arms",
  "Legs",
  "Abs",
] as const;
export type FocusFilter = (typeof focusFilters)[number];

const upper = ["chest", "back", "shoulders", "arms"];
const lower = ["legs", "glutes"];
// Program focus names that differ from the filter label.
const focusAlias: Partial<Record<FocusFilter, string[]>> = {
  Upper: upper,
  Lower: lower,
  Legs: lower,
  Abs: ["core"],
};

/** A program matches when it trains the chosen area; Full body means it trains upper and lower. */
export function matchesFocus(program: Program, filter: FocusFilter): boolean {
  const trains = (names: string[]) =>
    program.focus.some((area) => names.includes(area));
  if (filter === "All") return true;
  if (filter === "Full body") return trains(upper) && trains(lower);
  return trains(focusAlias[filter] ?? [filter.toLowerCase()]);
}

export function fitsEquipment(program: Program, owned: string[]): boolean {
  return program.days.every((day) =>
    day.exercises.every((item) => {
      const exercise = findCatalogExercise(item.catalogId);
      return (
        exercise !== undefined && hasEquipmentFor(exercise.mainEquipment, owned)
      );
    }),
  );
}

export function filterPrograms(
  list: Program[],
  filter: FocusFilter,
  owned: string[] | undefined,
): Program[] {
  return list.filter(
    (program) =>
      matchesFocus(program, filter) &&
      (!owned || fitsEquipment(program, owned)),
  );
}

// Words that do not identify a movement: equipment, positions, grips and body regions.
const fillerWords = new Set(
  wordsOf(
    "barbell dumbbell cable machine band handle kettlebell smith plate roller seated standing lying incline decline flat single one arm arms leg legs close wide reverse grip over bent with the and",
  ),
);

function wordsOf(text: string): string[] {
  return text.toLowerCase().match(/[a-z]{3,}/g) ?? [];
}

function movementWords(name: string): Set<string> {
  return new Set(wordsOf(name).filter((word) => !fillerWords.has(word)));
}

/**
 * The same movement on the same main body part with equipment you own, such as a dumbbell
 * bench press for a barbell one. Its movement words (name minus equipment and position words)
 * must match exactly, so a leg press never turns into a leg curl or a tuck crunch. Returns undefined when the exercise already fits or nothing qualifies.
 */
export function swapFor(
  exercise: Exercise,
  owned: string[],
): Exercise | undefined {
  if (hasEquipmentFor(exercise.mainEquipment, owned)) return undefined;
  const movement = [...movementWords(exercise.name)].sort().join(" ");
  if (!movement) return undefined;
  return catalog.exercises
    .filter(
      (candidate) =>
        candidate.id !== exercise.id &&
        candidate.bodyParts[0] === exercise.bodyParts[0] &&
        candidate.mainEquipment.length > 0 &&
        hasEquipmentFor(candidate.mainEquipment, owned) &&
        [...movementWords(candidate.name)].sort().join(" ") === movement,
    )
    .sort((a, b) => a.name.localeCompare(b.name))[0];
}

export function planRoutineId(program: Program, day: ProgramDay): string {
  return `plan:${program.id}:${day.id}`;
}

export function planName(program: Program, day: ProgramDay): string {
  return `${program.name} — ${day.name}`;
}

/** A routine for starting this day directly; its id marks sessions that came from a plan. */
export function planRoutine(
  program: Program,
  day: ProgramDay,
  unit: Unit,
  now: number,
): Routine {
  return {
    id: planRoutineId(program, day),
    name: planName(program, day),
    unit,
    createdAt: now,
    updatedAt: now,
  };
}

export function howItWorks(program: Program): string {
  const days = program.days.map((day) => day.name);
  return `Do ${days.join(", rest a day, then ")}, rest a day, then repeat.`;
}

export function restText(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60),
    rest = seconds % 60;
  return rest ? `${minutes} min ${rest} s` : `${minutes} min`;
}
