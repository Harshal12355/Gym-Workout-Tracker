import type { PastSession } from "./workout";

export const DAY_MS = 86_400_000;

export interface BodyPartLoad {
  bodyPart: string;
  setsLast7Days: number;
  setsLast30Days: number;
  lastTrainedAt: number | null;
}

export function bodyPartFrequency(
  history: PastSession[],
  bodyPartsByCatalogId: Map<string, string[]>,
  allBodyParts: string[],
  now: number,
): BodyPartLoad[] {
  const loads = new Map<string, BodyPartLoad>(
    allBodyParts.map((bodyPart) => [
      bodyPart,
      { bodyPart, setsLast7Days: 0, setsLast30Days: 0, lastTrainedAt: null },
    ]),
  );
  for (const past of history) {
    if (past.session.status !== "completed") continue;
    const { startedAt } = past.session;
    const inLast7Days = startedAt > now - 7 * DAY_MS;
    const inLast30Days = startedAt > now - 30 * DAY_MS;
    for (const set of past.sets) {
      if (!set.completed) continue;
      for (const bodyPart of bodyPartsOfSet(
        past,
        set.exerciseId,
        bodyPartsByCatalogId,
      )) {
        const load = loads.get(bodyPart);
        if (!load) continue;
        if (inLast7Days) load.setsLast7Days += 1;
        if (inLast30Days) load.setsLast30Days += 1;
        load.lastTrainedAt = Math.max(
          load.lastTrainedAt ?? startedAt,
          startedAt,
        );
      }
    }
  }
  return [...loads.values()].sort(
    (a, b) =>
      b.setsLast7Days - a.setsLast7Days ||
      b.setsLast30Days - a.setsLast30Days ||
      a.bodyPart.localeCompare(b.bodyPart),
  );
}

function bodyPartsOfSet(
  past: PastSession,
  exerciseId: string,
  bodyPartsByCatalogId: Map<string, string[]>,
): string[] {
  const exercise = past.exercises.find(
    (candidate) => candidate.id === exerciseId,
  );
  if (!exercise) return [];
  return [...new Set(bodyPartsByCatalogId.get(exercise.catalogId) ?? [])];
}
