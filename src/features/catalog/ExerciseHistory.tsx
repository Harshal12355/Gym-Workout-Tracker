import { useEffect, useState } from "react";
import { useRows } from "../../lib/data";
import { loadPastSessions } from "../history/pastSessions";
import { personalRecords, type ExerciseRecord } from "../../domain/records";
import { displayWeight, type Session, type Unit } from "../../domain/workout";

interface LoadedHistory {
  key: string;
  record: ExerciseRecord | undefined;
  error: string;
}

export function ExerciseHistory({
  uid,
  catalogId,
  unit,
  level,
}: {
  uid: string;
  catalogId: string;
  unit: Unit;
  level: "h2" | "h3";
}) {
  const sessions = useRows<Session>(`users/${uid}/sessions`, "startedAt");
  const completed = sessions.rows.filter(
    (session) => session.status === "completed",
  );
  // Keyed by ids so timer updates to the sessions snapshot do not reload history.
  const sessionKey = JSON.stringify(
    completed.map(({ id, startedAt }) => [id, startedAt]),
  );
  const key = `${uid}|${catalogId}|${sessionKey}`;
  const [loaded, setLoaded] = useState<LoadedHistory | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    const ids = (JSON.parse(sessionKey) as [string, number][]).map(
      ([id, startedAt]) => ({ id, startedAt }),
    );
    loadPastSessions(uid, ids, [catalogId]).then(
      (history) => {
        if (!cancelled)
          setLoaded({
            key,
            record: personalRecords(history).find(
              (record) => record.catalogId === catalogId,
            ),
            error: "",
          });
      },
      (cause: unknown) => {
        if (!cancelled)
          setLoaded({
            key,
            record: undefined,
            error: cause instanceof Error ? cause.message : "Unknown error",
          });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [uid, catalogId, sessionKey, key]);

  const current = loaded?.key === key ? loaded : undefined;
  const loading = !sessions.error && !current;
  const failure = sessions.error || current?.error;
  const SectionHeading = level;
  const record = current?.record;
  if (!loading && !failure && !record) return null;

  return (
    <section className="exerciseHistory">
      <SectionHeading>Your history</SectionHeading>
      {loading && <p role="status">Loading your history…</p>}
      {failure && (
        <p role="alert" className="error">
          Your history is unavailable right now ({failure}). Reconnect and open
          this page again.
        </p>
      )}
      {record && (
        <dl className="historyStats">
          <div>
            <dt>Best estimated 1RM</dt>
            <dd>{`${Math.round(displayWeight(record.bestOneRepMaxKg, unit) * 10) / 10} ${unit}`}</dd>
          </div>
          <div>
            <dt>Heaviest set</dt>
            <dd>{`${displayWeight(record.maxWeightKg, unit)} ${unit}`}</dd>
          </div>
          <div>
            <dt>Last trained</dt>
            <dd>
              {new Date(record.lastPerformedAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}
