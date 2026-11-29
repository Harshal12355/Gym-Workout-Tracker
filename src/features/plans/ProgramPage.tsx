import { useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { reportWriteError } from "../../lib/errors";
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
import type { Exercise } from "../../domain/workout";
import { useStartWorkout } from "./useStartWorkout";
import { howItWorks, planRoutine, restText, swapFor } from "./plans";

export function ProgramPage({ uid }: { uid: string }) {
  const { programId = "" } = useParams();
  const program = findProgram(programId);
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "";
  const [params] = useSearchParams();
  // A 30-day plan opens its locked and finished days read-only, so they cannot be done outside the plan.
  const preview = params.get("preview") === "1";
  const {
    start: begin,
    active,
    setError,
    error,
    loading,
  } = useStartWorkout(uid);
  const owned = useProfile(uid).profile?.equipment ?? [];
  const [dayId, setDayId] = useState(params.get("day") ?? ""),
    [opened, setOpened] = useState<OpenExercise | null>(null);
  if (!program)
    return (
      <>
        <Link className="back" to={`/${from}`}>
          ← Training
        </Link>
        <p role="status">This plan does not exist.</p>
      </>
    );
  const day = program.days.find((item) => item.id === dayId) ?? program.days[0];
  function start(program: Program, day: ProgramDay) {
    begin(planRoutine(program, day, readDefaultUnit(), Date.now()), day);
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
        ← Training
      </Link>
      <h1>{program.name}</h1>
      <p>{program.summary}</p>
      <p className="howItWorks">
        <strong>How it works.</strong> {howItWorks(program)}
      </p>
      {program.days.length > 1 && !preview && (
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
      {!preview && (
        <div className="actions planActions">
          <button
            type="button"
            disabled={Boolean(active) || loading}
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
      )}
      {active && !preview && (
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
