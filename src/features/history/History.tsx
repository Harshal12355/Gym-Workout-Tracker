import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { useRows } from "../../lib/data";
import { SyncStatus } from "../../components/SyncStatus";
import { clockText, elapsedSeconds, type Session } from "../../domain/workout";
export function History({ uid }: { uid: string }) {
  const sessions = useRows<Session>(`users/${uid}/sessions`, "startedAt");
  const finished = sessions.rows
    .filter(
      (session) =>
        session.status === "completed" || session.status === "discarded",
    )
    .reverse();
  return (
    <>
      <h1>Your history</h1>
      <p>Every session is a step forward.</p>
      <SyncStatus states={[sessions]} />
      {!sessions.loading && !finished.length && (
        <div className="empty">
          <h2>Your next session starts the story.</h2>
          <p>Finish a workout to see your logged sets here.</p>
          <Link to="/">
            Go to workouts
            <ArrowUpRight size={16} />
          </Link>
        </div>
      )}
      <div className="historyList">
        {finished.map((session) => (
          <Link key={session.id} to={`/session/${session.id}`}>
            <div>
              <time>
                {new Date(session.startedAt).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                })}
              </time>
              <h2>{session.name}</h2>
              <p>
                {clockText(
                  elapsedSeconds(session, session.endedAt ?? session.startedAt),
                )}{" "}
                · {session.status === "discarded" ? "Discarded" : "Completed"}
              </p>
            </div>
            <ArrowUpRight size={22} />
          </Link>
        ))}
      </div>
    </>
  );
}
