import { useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useRows } from "../../lib/data";
import { reportWriteError } from "../../lib/errors";
import { beginSession } from "../session/api";
import { saveRoutine } from "../routines/api";
import { readDefaultUnit } from "../settings/preferences";
import { useProfile } from "../settings/profile";
import { ExerciseDialog, type OpenExercise } from "../catalog/ExerciseDialog";
import { findCatalogExercise } from "../../domain/exerciseContent";
import {
  findProgram,
  programDayToRoutineExercises,
  type Program,
  type ProgramDay,
} from "../../domain/programs";
import type { Exercise, Session } from "../../domain/workout";
import { howItWorks, planRoutine, restText, swapFor } from "./plans";

export function ProgramPage({ uid }: { uid: string }) {
  const { programId = "" } = useParams();
  const program = findProgram(programId);
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "";
  const starting = useRef(false);
  const sessions = useRows<Session>(`users/${uid}/sessions`, "startedAt");
  const owned = useProfile(uid).profile?.equipment ?? [];
  const [dayId, setDayId] = useState(""),
    [opened, setOpened] = useState<OpenExercise | null>(null),
    [error, setError] = useState("");
  if (!program)
    return (
      <>
        <Link className="back" to={`/${from}`}>
          ← Workouts
        </Link>
        <p role="status">This plan does not exist.</p>
      </>
    );
  const day = program.days.find((item) => item.id === dayId) ?? program.days[0];
  const active = sessions.rows.some((session) => session.status === "active");
  function start(program: Program, day: ProgramDay) {
    if (starting.current) return;
    starting.current = true;
    setError("");
    try {
      const result = beginSession(
        uid,
        planRoutine(program, day, readDefaultUnit(), Date.now()),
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

  function saveAsRoutine(program: Program, day: ProgramDay) {
    setError("");
    try {
      const copy = {
        ...planRoutine(program, day, readDefaultUnit(), Date.now()),
        id: crypto.randomUUID(),
      };
      // The write queues locally, so the editor opens at once; a rejection is reported like Start's.
      void saveRoutine(uid, copy, programDayToRoutineExercises(day), []).catch(
        reportWriteError,
      );
      navigate(`/routines/${copy.id}/edit`);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save the routine.",
      );
    }
  }

  const open = (exercise: Exercise, trigger: HTMLElement) =>
    setOpened({ exercise, trigger });
  return (
    <>
      {opened && (
        <ExerciseDialog {...opened} uid={uid} onClose={() => setOpened(null)} />
      )}
      <Link className="back" to={`/${from}`}>
        ← Workouts
      </Link>
      <h1>{program.name}</h1>
      <p>{program.summary}</p>
      <p className="howItWorks">
        <strong>How it works.</strong> {howItWorks(program)}
      </p>
      {program.days.length > 1 && (
        <div className="segmented" role="group" aria-label="Days">
          {program.days.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={item.id === day.id}
              onClick={() => setDayId(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions planActions">
        <button
          type="button"
          disabled={active || sessions.loading}
          onClick={() => start(program, day)}
        >
          Start
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => saveAsRoutine(program, day)}
        >
          Save as routine
        </button>
      </div>
      {active && (
        <p className="hint">
          Finish your current workout before starting another.
        </p>
      )}
      <p className="hint">
        Sets and reps come from the plan; your training goal does not change
        them.
      </p>
      <ol className="planExercises">
        {day.exercises.map((item, index) => {
          const exercise = findCatalogExercise(item.catalogId);
          if (!exercise) return null;
          const swap = swapFor(exercise, owned);
          return (
            <li key={index}>
              <button
                type="button"
                className="exerciseNameButton"
                onClick={(event) => open(exercise, event.currentTarget)}
              >
                {exercise.name}
              </button>
              <small>
                {item.sets} × {item.reps}
                {item.note ? ` (${item.note})` : ""} · Rest{" "}
                {restText(item.restSeconds)}
              </small>
              {swap && (
                <small className="swapHint">
                  Swap:{" "}
                  <button
                    type="button"
                    className="exerciseNameButton"
                    onClick={(event) => open(swap, event.currentTarget)}
                  >
                    {swap.name}
                  </button>
                </small>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
