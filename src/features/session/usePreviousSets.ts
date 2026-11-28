import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { getDatabase } from "../../lib/firebase";
import {
  previousSessionCandidates,
  previousSetsByCatalog,
  type LoggedSet,
  type PastSession,
  type RoutineExercise,
  type Session,
} from "../../domain/workout";
interface Result {
  key: string;
  sets: Map<string, LoggedSet[]>;
}
const noSets = new Map<string, LoggedSet[]>();
export function usePreviousSets(
  uid: string,
  current: Session | undefined,
  sessions: Session[],
  catalogIds: string[],
): Map<string, LoggedSet[]> {
  const candidates =
    current?.status === "active"
      ? previousSessionCandidates(sessions, current)
      : [];
  // Keyed by ids so timer and rest updates to the sessions snapshot do not re-read history.
  const candidateKey = JSON.stringify(
    candidates.map(({ id, startedAt }) => [id, startedAt]),
  );
  const catalogKey = JSON.stringify([...new Set(catalogIds)].sort());
  const key = `${uid}|${candidateKey}|${catalogKey}`;
  const [result, setResult] = useState<Result>({ key, sets: noSets });
  useEffect(() => {
    let cancelled = false;
    const ordered = (JSON.parse(candidateKey) as [string, number][]).map(
      ([id, startedAt]) => ({ id, startedAt }),
    );
    void loadPreviousSets(
      uid,
      ordered,
      JSON.parse(catalogKey) as string[],
    ).then((sets) => {
      if (!cancelled) setResult({ key, sets });
    });
    return () => {
      cancelled = true;
    };
  }, [uid, candidateKey, catalogKey, key]);
  return result.key === key ? result.sets : noSets;
}
async function loadPreviousSets(
  uid: string,
  candidates: Pick<Session, "id" | "startedAt">[],
  catalogIds: string[],
): Promise<Map<string, LoggedSet[]>> {
  if (!candidates.length || !catalogIds.length) return noSets;
  const read = <T>(sessionId: string, name: "exercises" | "sets") =>
    getDocs(
      collection(getDatabase(), "users", uid, "sessions", sessionId, name),
    ).then((snapshot) => snapshot.docs.map((doc) => doc.data() as T));
  try {
    const exerciseLists = await Promise.all(
      candidates.map(({ id }) => read<RoutineExercise>(id, "exercises")),
    );
    const matches = candidates.flatMap((session, position) =>
      exerciseLists[position].some((exercise) =>
        catalogIds.includes(exercise.catalogId),
      )
        ? [{ session, exercises: exerciseLists[position] }]
        : [],
    );
    const setLists = await Promise.all(
      matches.map(({ session }) => read<LoggedSet>(session.id, "sets")),
    );
    const history: PastSession[] = matches.map((match, position) => ({
      session: { status: "completed", startedAt: match.session.startedAt },
      exercises: match.exercises,
      sets: setLists[position],
    }));
    return previousSetsByCatalog(history, catalogIds);
  } catch {
    // Previous values are a display aid; without cached history (offline, memory cache) rows show none.
    return noSets;
  }
}
