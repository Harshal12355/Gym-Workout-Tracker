import { useEffect, useState } from "react";
import { loadPastSessions } from "../history/pastSessions";
import {
  previousSessionCandidates,
  previousSetsByCatalog,
  type LoggedSet,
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
  try {
    const history = await loadPastSessions(uid, candidates, catalogIds);
    return previousSetsByCatalog(history, catalogIds);
  } catch {
    // Previous values are a display aid; without cached history (offline, memory cache) rows show none.
    return noSets;
  }
}
