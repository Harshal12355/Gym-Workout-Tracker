import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Pencil, Plus } from "lucide-react";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { getDatabase } from "../../lib/firebase";
import { useRows } from "../../lib/data";
import { reportWriteError } from "../../lib/errors";
import { beginSession } from "../session/api";
import { SyncStatus } from "../../components/SyncStatus";
import type { Routine, RoutineExercise, Session } from "../../domain/workout";
export function Routines({ uid }: { uid: string }) {
  const routines = useRows<Routine>(`users/${uid}/routines`, "createdAt");
  const sessions = useRows<Session>(`users/${uid}/sessions`, "startedAt");
  const navigate = useNavigate(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const active = sessions.rows.filter((session) => session.status === "active");
  async function start(routine: Routine) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (active.length) {
        navigate(`/session/${active[0].id}`);
        return;
      }
      const targets = await getDocs(
        query(
          collection(
            getDatabase(),
            "users",
            uid,
            "routines",
            routine.id,
            "exercises",
          ),
          orderBy("order"),
        ),
      );
      const result = beginSession(
        uid,
        routine,
        targets.docs.map((row) => row.data() as RoutineExercise),
      );
      void result.saved.catch(reportWriteError);
      navigate(`/session/${result.id}`);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to start workout.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="pageHeading">
        <div>
          <h1>Your routines</h1>
          <p>A plan for your next good session.</p>
        </div>
        <Link className="button" to="/routines/new">
          <Plus size={18} />
          Create routine
        </Link>
      </div>
      <SyncStatus states={[routines, sessions]} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {active.map((session) => (
        <Link className="resume" key={session.id} to={`/session/${session.id}`}>
          <span>
            <strong>Continue your workout</strong>
            <br />
            {session.name}
          </span>
          <ArrowRight />
        </Link>
      ))}
      <div className="routineList">
        {routines.rows.map((routine, index) => (
          <article className="routine" key={routine.id}>
            <span className="routineNumber">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div>
              <h2>{routine.name}</h2>
              <p>Weights in {routine.unit} · Your routine</p>
              <div className="actions">
                <button
                  disabled={busy || sessions.loading}
                  onClick={() => void start(routine)}
                  aria-label={`Start ${routine.name}`}
                >
                  Start workout
                  <ArrowRight size={17} />
                </button>
                <Link
                  className="iconButton"
                  aria-label={`Edit ${routine.name}`}
                  to={`/routines/${routine.id}/edit`}
                >
                  <Pencil size={18} />
                </Link>
              </div>
            </div>
          </article>
        ))}
      </div>
      {!routines.loading && !routines.rows.length && (
        <div className="empty">
          <h2>Build your first routine.</h2>
          <p>Pick exercises, set your targets, and make it yours.</p>
          <Link to="/routines/new">
            Create a routine <ArrowRight size={16} />
          </Link>
        </div>
      )}
      <p className="footnote">
        No routine limits. Just the work you want to do.
      </p>
    </>
  );
}
