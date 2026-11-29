import catalog from "../../catalog/exercises.json";
import content from "../../catalog/exercise-content.json";
import type { Exercise } from "./workout";

export interface ExerciseContent {
  level: string | null;
  mechanic: string | null;
  force: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  instructions: string[];
  // Start position first, end position second.
  images: string[];
}

const contentById: Record<string, ExerciseContent> = content;

export function exerciseContent(
  catalogId: string,
): ExerciseContent | undefined {
  return Object.hasOwn(contentById, catalogId)
    ? contentById[catalogId]
    : undefined;
}

export function findCatalogExercise(catalogId: string): Exercise | undefined {
  return catalog.exercises.find((exercise) => exercise.id === catalogId);
}

export function howToUrl(exerciseName: string): string {
  const query = encodeURIComponent(`${exerciseName} exercise form`);
  return `https://www.youtube.com/results?search_query=${query}`;
}
