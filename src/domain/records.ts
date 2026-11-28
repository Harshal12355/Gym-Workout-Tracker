import { estimateOneRepMax } from "./calculators";
import type { LoggedSet, PastSession } from "./workout";

export interface ExerciseRecord {
  catalogId: string;
  name: string;
  maxWeightKg: number;
  bestOneRepMaxKg: number;
  bestSessionVolumeKg: number;
  sessionCount: number;
  lastPerformedAt: number;
}

export function personalRecords(history: PastSession[]): ExerciseRecord[] {
  const records = new Map<string, ExerciseRecord>();
  for (const past of history) {
    if (past.session.status !== "completed") continue;
    for (const record of sessionRecords(past)) {
      const existing = records.get(record.catalogId);
      records.set(
        record.catalogId,
        existing ? mergeRecords(existing, record) : record,
      );
    }
  }
  return [...records.values()].sort(
    (a, b) =>
      b.lastPerformedAt - a.lastPerformedAt || a.name.localeCompare(b.name),
  );
}

export interface ProgressPoint {
  startedAt: number;
  bestOneRepMaxKg: number;
}

export function oneRepMaxHistory(
  history: PastSession[],
  catalogId: string,
): ProgressPoint[] {
  const points: ProgressPoint[] = [];
  for (const past of history) {
    if (past.session.status !== "completed") continue;
    const exerciseIds = new Set(
      past.exercises
        .filter((exercise) => exercise.catalogId === catalogId)
        .map((exercise) => exercise.id),
    );
    const sets = past.sets.filter(
      (set) => set.completed && exerciseIds.has(set.exerciseId),
    );
    if (!sets.length) continue;
    points.push({
      startedAt: past.session.startedAt,
      bestOneRepMaxKg: Math.max(
        ...sets.map((set) => estimateOneRepMax(set.weightKg, set.reps)),
      ),
    });
  }
  return points.sort((a, b) => a.startedAt - b.startedAt);
}

function sessionRecords(past: PastSession): ExerciseRecord[] {
  const groups = new Map<string, { name: string; sets: LoggedSet[] }>();
  for (const exercise of [...past.exercises].sort(
    (a, b) => a.order - b.order,
  )) {
    const sets = past.sets.filter(
      (set) => set.exerciseId === exercise.id && set.completed,
    );
    if (!sets.length) continue;
    const group = groups.get(exercise.catalogId) ?? {
      name: exercise.name,
      sets: [],
    };
    group.sets.push(...sets);
    groups.set(exercise.catalogId, group);
  }
  return [...groups].map(([catalogId, { name, sets }]) => ({
    catalogId,
    name,
    maxWeightKg: Math.max(...sets.map((set) => set.weightKg)),
    bestOneRepMaxKg: Math.max(
      ...sets.map((set) => estimateOneRepMax(set.weightKg, set.reps)),
    ),
    bestSessionVolumeKg: sets.reduce(
      (total, set) => total + set.weightKg * set.reps,
      0,
    ),
    sessionCount: 1,
    lastPerformedAt: past.session.startedAt,
  }));
}

function mergeRecords(a: ExerciseRecord, b: ExerciseRecord): ExerciseRecord {
  const newest = b.lastPerformedAt > a.lastPerformedAt ? b : a;
  return {
    catalogId: a.catalogId,
    name: newest.name,
    maxWeightKg: Math.max(a.maxWeightKg, b.maxWeightKg),
    bestOneRepMaxKg: Math.max(a.bestOneRepMaxKg, b.bestOneRepMaxKg),
    bestSessionVolumeKg: Math.max(a.bestSessionVolumeKg, b.bestSessionVolumeKg),
    sessionCount: a.sessionCount + b.sessionCount,
    lastPerformedAt: newest.lastPerformedAt,
  };
}
