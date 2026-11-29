import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useRows } from "../../lib/data";
import { reportWriteError } from "../../lib/errors";
import { beginSession } from "../session/api";
import {
  programDayToRoutineExercises,
  type ProgramDay,
} from "../../domain/programs";
import type { Routine, Session } from "../../domain/workout";

/** Starts a workout from a program day and opens it; `active` is the workout already in progress, if any. */
export function useStartWorkout(uid: string) {
  const navigate = useNavigate();
  const starting = useRef(false);
  const sessions = useRows<Session>(`users/${uid}/sessions`, "startedAt");
  const [error, setError] = useState("");
  const active = sessions.rows.find((session) => session.status === "active");

  function start(routine: Routine, day: ProgramDay) {
    if (starting.current) return;
    starting.current = true;
    setError("");
    try {
      const result = beginSession(
        uid,
        routine,
        programDayToRoutineExercises(day),
      );
      void result.saved.catch(reportWriteError);
      navigate(`/session/${result.id}`);
    } catch (cause) {
      starting.current = false;
      setError(
        cause instanceof Error ? cause.message : "Unable to start workout.",
      );
    }
  }

  return {
    start,
    active,
    error,
    setError,
    loading: sessions.loading,
    sessions: sessions.rows,
  };
}
