export type Unit = "kg" | "lb";
export interface Routine {
  id: string;
  name: string;
  unit: Unit;
  createdAt: number;
  updatedAt: number;
}
export interface RoutineExercise {
  id: string;
  catalogId: string;
  name: string;
  order: number;
  targetSets: number;
  targetReps: number;
  restSeconds: number;
}
export interface Session {
  id: string;
  routineId: string;
  name: string;
  unit: Unit;
  status: "active" | "completed" | "discarded";
  startedAt: number;
  endedAt: number | null;
  pausedAt: number | null;
  pausedMs: number;
  restEndsAt: number | null;
  deviceId: string;
  writerVersion: number;
}
export interface LoggedSet {
  id: string;
  exerciseId: string;
  index: number;
  weightKg: number;
  reps: number;
  completed: boolean;
  deviceId: string;
  writerVersion: number;
}
export interface Exercise {
  id: string;
  name: string;
  bodyParts: string[];
  mainEquipment: string[];
  supportEquipment: string[];
}
export function validateExercise(exercise: RoutineExercise): void {
  if (
    !exercise.name.trim() ||
    exercise.name.length > 160 ||
    !Number.isInteger(exercise.targetSets) ||
    exercise.targetSets < 1 ||
    exercise.targetSets > 20 ||
    !Number.isInteger(exercise.targetReps) ||
    exercise.targetReps < 1 ||
    exercise.targetReps > 1000 ||
    !Number.isInteger(exercise.restSeconds) ||
    exercise.restSeconds < 0 ||
    exercise.restSeconds > 3600
  )
    throw new Error("Use 1–20 sets, 1–1000 reps and 0–3600 rest seconds.");
}
export function validateSet(weightKg: number, reps: number): void {
  if (
    !Number.isFinite(weightKg) ||
    weightKg < 0 ||
    weightKg > 2000 ||
    !Number.isInteger(reps) ||
    reps < 1 ||
    reps > 1000
  )
    throw new Error(
      "Enter a weight from 0–2000 kg and 1–1000 whole repetitions.",
    );
}
export function startSession(
  routine: Routine,
  exercises: RoutineExercise[],
  id: string,
  deviceId: string,
  now: number,
): { session: Session; exercises: RoutineExercise[] } {
  if (!exercises.length || exercises.length > 50)
    throw new Error("Choose 1–50 exercises before starting.");
  exercises.forEach(validateExercise);
  return {
    session: {
      id,
      routineId: routine.id,
      name: routine.name,
      unit: routine.unit,
      status: "active",
      startedAt: now,
      endedAt: null,
      pausedAt: null,
      pausedMs: 0,
      restEndsAt: null,
      deviceId,
      writerVersion: 0,
    },
    exercises: structuredClone(exercises),
  };
}
export function elapsedSeconds(
  session: Pick<Session, "startedAt" | "endedAt" | "pausedAt" | "pausedMs">,
  now: number,
): number {
  return Math.max(
    0,
    Math.floor(
      ((session.endedAt ?? session.pausedAt ?? now) -
        session.startedAt -
        session.pausedMs) /
        1000,
    ),
  );
}
export function restSecondsRemaining(
  deadline: number | null,
  now: number,
): number {
  return Math.max(0, Math.ceil(((deadline ?? now) - now) / 1000));
}
export function weightInKg(weight: number, unit: Unit): number {
  return unit === "kg" ? weight : weight * 0.45359237;
}
export function displayWeight(weightKg: number, unit: Unit): number {
  return (
    Math.round((unit === "kg" ? weightKg : weightKg / 0.45359237) * 100) / 100
  );
}
export function clockText(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
