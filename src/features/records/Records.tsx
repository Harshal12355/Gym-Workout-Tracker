import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { useRows } from "../../lib/data";
import { SyncStatus } from "../../components/SyncStatus";
import { loadPastSessions } from "../history/pastSessions";
import { oneRepMaxHistory, personalRecords } from "../../domain/records";
import {
  displayWeight,
  toUnit,
  type PastSession,
  type Session,
  type Unit,
} from "../../domain/workout";
import { ProgressChart } from "./ProgressChart";

interface Loaded {
  key: string;
  history: PastSession[];
  error: string;
}

export function Records({ uid }: { uid: string }) {
  const [unit, setUnit] = useState<Unit>("kg");
  const sessions = useRows<Session>(`users/${uid}/sessions`, "startedAt");
  const completed = sessions.rows.filter(
    (session) => session.status === "completed",
  );
  // Keyed by ids so timer updates to the sessions snapshot do not reload history.
  const sessionKey = JSON.stringify(
    completed.map(({ id, startedAt }) => [id, startedAt]),
  );
  const key = `${uid}|${sessionKey}`;
  const [loaded, setLoaded] = useState<Loaded | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    const ids = (JSON.parse(sessionKey) as [string, number][]).map(
      ([id, startedAt]) => ({ id, startedAt }),
    );
    loadPastSessions(uid, ids).then(
      (history) => {
        if (!cancelled) setLoaded({ key, history, error: "" });
      },
      (cause: unknown) => {
        if (!cancelled)
          setLoaded({
            key,
            history: [],
            error: cause instanceof Error ? cause.message : "Unknown error",
          });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [uid, sessionKey, key]);

  const current = loaded?.key === key ? loaded : undefined;
  const loading = sessions.loading || !current;
  const history = current?.history ?? [];
  const records = personalRecords(history);

  return (
    <>
      <h1>Personal records</h1>
      <p>Your heaviest sets, best estimated one-rep maxes and volume.</p>
      <SyncStatus states={[sessions]} />
      <label className="recordUnit">
        Display unit
        <select
          value={unit}
          onChange={(event) => setUnit(toUnit(event.target.value))}
        >
          <option value="kg">kg</option>
          <option value="lb">lb</option>
        </select>
      </label>
      {current?.error && (
        <p role="alert" className="error">
          Records could not load: {current.error}. Open this page again once you
          are online.
        </p>
      )}
      {loading && !current?.error && <p role="status">Loading records…</p>}
      {!loading && !sessions.error && !current?.error && !records.length && (
        <div className="empty">
          <h2>No records yet.</h2>
          <p>Finish a workout to see your records here.</p>
          <Link to="/">
            Go to routines
            <ArrowUpRight size={16} />
          </Link>
        </div>
      )}
      <div className="recordList">
        {records.map((record) => (
          <article key={record.catalogId} className="record">
            <h2>
              <Link to={`/exercise/${record.catalogId}`}>{record.name}</Link>
            </h2>
            <dl>
              <div>
                <dt>Heaviest set</dt>
                <dd>{`${displayWeight(record.maxWeightKg, unit)} ${unit}`}</dd>
              </div>
              <div>
                <dt>Best estimated 1RM</dt>
                <dd>{`${Math.round(displayWeight(record.bestOneRepMaxKg, unit) * 10) / 10} ${unit}`}</dd>
              </div>
              <div>
                <dt>Best session volume</dt>
                <dd>{`${displayWeight(record.bestSessionVolumeKg, unit)} ${unit}`}</dd>
              </div>
              <div>
                <dt>Sessions</dt>
                <dd>{record.sessionCount}</dd>
              </div>
              <div>
                <dt>Last trained</dt>
                <dd>
                  {new Date(record.lastPerformedAt).toLocaleDateString(
                    undefined,
                    { month: "short", day: "numeric", year: "numeric" },
                  )}
                </dd>
              </div>
            </dl>
            <ProgressChart
              points={oneRepMaxHistory(history, record.catalogId)}
              unit={unit}
              name={record.name}
            />
          </article>
        ))}
      </div>
    </>
  );
}
