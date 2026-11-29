import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import catalog from "../../../catalog/exercises.json";
import { useRows } from "../../lib/data";
import { SyncStatus } from "../../components/SyncStatus";
import { BodyMap } from "./BodyMap";
import { mappedMaxSets } from "../../domain/bodyMap";
import { loadPastSessions } from "../history/pastSessions";
import {
  DAY_MS,
  bodyPartFrequency,
  type BodyPartLoad,
} from "../../domain/frequency";
import type { PastSession, Session } from "../../domain/workout";

const bodyPartsByCatalogId = new Map<string, string[]>(
  catalog.exercises.map((exercise) => [exercise.id, exercise.bodyParts]),
);
const allBodyParts = [
  ...new Set(catalog.exercises.flatMap((exercise) => exercise.bodyParts)),
].sort();

interface Loaded {
  key: string;
  now: number;
  history: PastSession[];
  error: string;
}

export function Frequency({ uid }: { uid: string }) {
  const sessions = useRows<Session>(`users/${uid}/sessions`, "startedAt");
  const completed = sessions.rows.filter(
    (session) => session.status === "completed",
  );
  // Keyed by ids so timer updates to the sessions snapshot do not reload history.
  const sessionKey = JSON.stringify(
    completed.map(({ id, startedAt }) => [id, startedAt]),
  );
  const key = `${uid}|${sessionKey}`;
  const toggle = (part: string) =>
    setSelected((now) => (now === part ? null : part));
  const [loaded, setLoaded] = useState<Loaded | undefined>(undefined);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const now = Date.now();
    const ids = (JSON.parse(sessionKey) as [string, number][])
      .filter(([, startedAt]) => startedAt > now - 30 * DAY_MS)
      .map(([id, startedAt]) => ({ id, startedAt }));
    loadPastSessions(uid, ids).then(
      (history) => {
        if (!cancelled) setLoaded({ key, now, history, error: "" });
      },
      (cause: unknown) => {
        if (!cancelled)
          setLoaded({
            key,
            now,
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
  const loads = current
    ? bodyPartFrequency(
        current.history,
        bodyPartsByCatalogId,
        allBodyParts,
        current.now,
      )
    : [];
  const hasSets = loads.some((load) => load.setsLast30Days > 0);
  const maxSetsLast7Days = mappedMaxSets(loads);

  return (
    <>
      <h1>Muscle frequency</h1>
      <p>Sets per body part over the last 7 and 30 days.</p>
      <SyncStatus states={[sessions]} />
      {current?.error && (
        <p role="alert" className="error">
          Frequency could not load: {current.error}. Open this page again once
          you are online.
        </p>
      )}
      {loading && !current?.error && (
        <p role="status">Loading muscle frequency…</p>
      )}
      {!loading && !sessions.error && !current?.error && !hasSets && (
        <div className="empty">
          <h2>No recent training.</h2>
          <p>Finish a workout to see muscle frequency here.</p>
          <Link to="/">
            Go to routines
            <ArrowUpRight size={16} />
          </Link>
        </div>
      )}
      {current && !current.error && hasSets && (
        <BodyMap loads={loads} selected={selected} onSelect={toggle} />
      )}
      {current && !current.error && hasSets && (
        <table className="frequencyTable">
          <caption className="srOnly">
            Completed sets per body part over the last 7 and 30 days
          </caption>
          <thead>
            <tr>
              <th scope="col">Body part</th>
              <th scope="col">7 days</th>
              <th scope="col">30 days</th>
              <th scope="col">Last trained</th>
            </tr>
          </thead>
          <tbody>
            {loads.map((load) => (
              <FrequencyRow
                key={load.bodyPart}
                load={load}
                selected={load.bodyPart === selected}
                onToggle={toggle}
                maxSetsLast7Days={maxSetsLast7Days}
                now={current.now}
              />
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function FrequencyRow({
  load,
  selected,
  onToggle,
  maxSetsLast7Days,
  now,
}: {
  load: BodyPartLoad;
  selected: boolean;
  onToggle: (bodyPart: string) => void;
  maxSetsLast7Days: number;
  now: number;
}) {
  const percent =
    maxSetsLast7Days === 0
      ? 0
      : Math.min(
          100,
          Math.round((load.setsLast7Days / maxSetsLast7Days) * 100),
        );
  return (
    <tr className={selected ? "selectedRow" : undefined}>
      <th scope="row">
        <button
          type="button"
          className="rowSelect"
          aria-pressed={selected}
          onClick={() => onToggle(load.bodyPart)}
        >
          {load.bodyPart}
        </button>
      </th>
      <td>
        {load.setsLast7Days}
        <span
          className="frequencyBar"
          style={{ inlineSize: `${percent}%` }}
          aria-hidden="true"
        />
      </td>
      <td>{load.setsLast30Days}</td>
      <td>{lastTrainedText(load.lastTrainedAt, now)}</td>
    </tr>
  );
}

function lastTrainedText(lastTrainedAt: number | null, now: number): string {
  if (lastTrainedAt === null) return "Not in 30 days";
  // Calendar days, rounded so 23- and 25-hour daylight-saving days still count as one.
  const days = Math.max(
    0,
    Math.round((startOfDay(now) - startOfDay(lastTrainedAt)) / DAY_MS),
  );
  if (days === 0) return "Today";
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
}

function startOfDay(time: number): number {
  return new Date(time).setHours(0, 0, 0, 0);
}
