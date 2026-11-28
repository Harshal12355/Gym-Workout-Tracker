export type Unit = "kg" | "lb";
export function toUnit(value: string): Unit {
  return value === "lb" ? "lb" : "kg";
}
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
  /** True groups this exercise with the next one in `order`. Absent means false. */
  supersetWithNext?: boolean;
}
export interface Session {
  id: string;
  routineId: string;
  name: string;
  unit: Unit;
  /** `restoring` is a backup restore in progress; screens treat it as not yet present. */
  status: "active" | "completed" | "discarded" | "restoring";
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
export interface PastSession {
  session: Pick<Session, "status" | "startedAt">;
  exercises: RoutineExercise[];
  sets: LoggedSet[];
}
export function previousSessionCandidates(
  sessions: Session[],
  current: Session,
  limit = 20,
): Session[] {
  return sessions
    .filter(
      (session) =>
        session.id !== current.id &&
        session.status === "completed" &&
        session.startedAt < current.startedAt,
    )
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, limit);
}
export function previousSetsByCatalog(
  history: PastSession[],
  catalogIds: string[],
): Map<string, LoggedSet[]> {
  const newestFirst = history
    .filter((past) => past.session.status === "completed")
    .sort((a, b) => b.session.startedAt - a.session.startedAt);
  const found = new Map<string, LoggedSet[]>();
  for (const catalogId of catalogIds) {
    const sets = findCompletedSets(newestFirst, catalogId);
    if (sets) found.set(catalogId, sets);
  }
  return found;
}
function findCompletedSets(
  newestFirst: PastSession[],
  catalogId: string,
): LoggedSet[] | undefined {
  for (const past of newestFirst) {
    const exercises = past.exercises
      .filter((exercise) => exercise.catalogId === catalogId)
      .sort((a, b) => a.order - b.order);
    for (const exercise of exercises) {
      const sets = past.sets
        .filter((set) => set.exerciseId === exercise.id && set.completed)
        .sort((a, b) => a.index - b.index);
      if (sets.length) return sets;
    }
  }
  return undefined;
}
export function supersetGroups(
  exercises: RoutineExercise[],
): RoutineExercise[][] {
  const groups: RoutineExercise[][] = [];
  let open = false;
  for (const exercise of [...exercises].sort((a, b) => a.order - b.order)) {
    if (open) groups[groups.length - 1].push(exercise);
    else groups.push([exercise]);
    open = exercise.supersetWithNext === true;
  }
  return groups;
}
/** The last exercise has no next one to link to, so its flag is cleared before saving. */
export function normalizeSupersets(
  exercises: RoutineExercise[],
): RoutineExercise[] {
  const last = supersetGroups(exercises).flat().at(-1);
  return exercises.map((exercise) =>
    exercise === last && exercise.supersetWithNext
      ? { ...exercise, supersetWithNext: false }
      : exercise,
  );
}

export interface Progression {
  weightKg: number;
  reason: "increase" | "repeat";
}
// Double progression: add weight once every target set was done at the working weight
// for the target reps. Lighter warm-up sets do not count either way.
export function suggestNextWeight(
  previous: LoggedSet[],
  target: Pick<RoutineExercise, "targetSets" | "targetReps">,
  unit: Unit,
): Progression | undefined {
  if (!previous.length) return undefined;
  const weightKg = Math.max(...previous.map((set) => set.weightKg));
  if (weightKg === 0) return undefined;
  const working = previous.filter((set) => set.weightKg === weightKg);
  if (
    working.length < target.targetSets ||
    working.some((set) => set.reps < target.targetReps)
  )
    return { weightKg, reason: "repeat" };
  const stepKg = unit === "kg" ? 2.5 : weightInKg(5, "lb");
  return {
    weightKg: roundNextWeight(weightKg + stepKg, unit),
    reason: "increase",
  };
}
function roundNextWeight(weightKg: number, unit: Unit): number {
  const halfSteps = (value: number) => Math.round(value * 2) / 2;
  if (unit === "kg") return halfSteps(weightKg);
  return weightInKg(halfSteps(weightKg / weightInKg(1, "lb")), "lb");
}
