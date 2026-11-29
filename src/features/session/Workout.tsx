import { Fragment, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Pause, Play, Timer, ArrowRight } from "lucide-react";
import { reportWriteError } from "../../lib/errors";
import { useRows } from "../../lib/data";
import { deviceId } from "../../lib/firebase";
import { SyncStatus } from "../../components/SyncStatus";
import { SetRow } from "./SetRow";
import {
  exerciseContent,
  findCatalogExercise,
  howToUrl,
} from "../../domain/exerciseContent";
import { ExerciseDialog, type OpenExercise } from "../catalog/ExerciseDialog";
import { usePreviousSets } from "./usePreviousSets";
import { saveSet, updateSession, takeOverSession } from "./api";
import {
  playRestAlert,
  primeRestSound,
  readRestAlertSettings,
  saveRestAlertSettings,
  speakRestCue,
  supportsVoice,
  type RestAlertSettings,
} from "./restAlert";
import {
  clockText,
  displayWeight,
  elapsedSeconds,
  restSecondsRemaining,
  suggestNextWeight,
  supersetGroups,
  type Progression,
  type Session,
  type RoutineExercise,
  type LoggedSet,
  type Unit,
} from "../../domain/workout";

export function Workout({ uid }: { uid: string }) {
  const { id = "" } = useParams();
  const sessions = useRows<Session>(`users/${uid}/sessions`),
    exercises = useRows<RoutineExercise>(
      `users/${uid}/sessions/${id}/exercises`,
      "order",
    ),
    sets = useRows<LoggedSet>(`users/${uid}/sessions/${id}/sets`);
  const [now, setNow] = useState(() => Date.now()),
    [error, setError] = useState(""),
    [discarding, setDiscarding] = useState(false),
    [restAlert, setRestAlert] = useState(readRestAlertSettings),
    [opened, setOpened] = useState<OpenExercise | null>(null);
  const session = sessions.rows.find(
    (row) => row.id === id && row.status !== "restoring",
  );
  const rest = restSecondsRemaining(session?.restEndsAt ?? null, now);
  const catalogIds = [
    ...new Set(exercises.rows.map((exercise) => exercise.catalogId)),
  ];
  const previousSets = usePreviousSets(uid, session, sessions.rows, catalogIds);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    const refresh = () => setNow(Date.now());
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const restEndsAt = session?.restEndsAt ?? null,
    alertable =
      session?.status === "active" &&
      session.pausedAt === null &&
      session.deviceId === deviceId;
  // Armed on the absolute deadline, so skipping, a new set, pausing or a takeover cancels it.
  useEffect(() => {
    if (!alertable || restEndsAt === null || restEndsAt <= Date.now()) return;
    const remainingMs = restEndsAt - Date.now();
    const timers = [
      setTimeout(() => {
        if (document.visibilityState === "visible") playRestAlert(restAlert);
      }, remainingMs),
    ];
    // Rest length is not stored, so a warning is only armed when the rest starts with over 15 s left.
    if (restAlert.voice && remainingMs > 15000)
      timers.push(
        setTimeout(() => {
          if (document.visibilityState === "visible")
            speakRestCue("Ten seconds");
        }, remainingMs - 10000),
      );
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, [alertable, restEndsAt, restAlert]);
  function changeRestAlert(next: RestAlertSettings) {
    setRestAlert(next);
    saveRestAlertSettings(next);
  }
  function write(action: () => Promise<void>) {
    try {
      setError("");
      void action().catch((cause: Error) => {
        reportWriteError(cause);
        setError(
          `Changes could not sync: ${cause.message}. Your last confirmed values are shown; reconnect and retry.`,
        );
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save.");
    }
  }
  if (!session)
    return (
      <>
        <p role="status">
          {sessions.loading
            ? "Loading workout…"
            : "Workout not found on this device."}
        </p>
        <Link to="/">Back to routines</Link>
      </>
    );
  const finished = session.status !== "active",
    foreign = session.deviceId !== deviceId;
  const completed = sets.rows.filter((set) => set.completed),
    total = exercises.rows.reduce(
      (sum, exercise) => sum + exercise.targetSets,
      0,
    );
  const canVibrate = "vibrate" in navigator;
  const canSpeak = supportsVoice();
  function finish(status: "completed" | "discarded") {
    if (!session || foreign) return;
    if (status === "completed" && !completed.length) {
      setError("Log at least one set before finishing.");
      return;
    }
    write(() =>
      updateSession(uid, session, {
        status,
        endedAt: Date.now(),
        pausedMs:
          session.pausedMs +
          (session.pausedAt ? Date.now() - session.pausedAt : 0),
        pausedAt: null,
        restEndsAt: null,
      }),
    );
  }
  return (
    <>
      {opened && (
        <ExerciseDialog {...opened} uid={uid} onClose={() => setOpened(null)} />
      )}
      <Link className="back" to={finished ? "/history" : "/"}>
        ← {finished ? "History" : "Routines"}
      </Link>
      <div className="pageHeading">
        <div>
          {finished && (
            <h2>
              {session.status === "completed"
                ? "Workout complete"
                : "Workout discarded"}
            </h2>
          )}
          <h1>{session.name}</h1>
          <p>
            {finished
              ? new Date(session.startedAt).toLocaleDateString(undefined, {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })
              : "One set at a time."}
          </p>
        </div>
        <div className="workoutClock">
          <Timer size={18} />
          <span>{clockText(elapsedSeconds(session, now))}</span>
        </div>
      </div>
      <SyncStatus states={[sessions, exercises, sets]} />
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {foreign && !finished && (
        <div className="notice">
          <p>
            This workout is open on another device. Take over while online to
            log here. Queued edits from the previous device may be rejected.
          </p>
          <button
            className="secondary"
            onClick={() => write(() => takeOverSession(uid, id))}
          >
            Continue on this device
          </button>
        </div>
      )}
      <div className="sessionBar">
        <span>
          <strong>{completed.length}</strong> / {total} sets logged
        </span>
        {!finished && (
          <button
            className="secondary"
            disabled={foreign}
            aria-label={session.pausedAt ? "Resume workout" : "Pause workout"}
            onClick={() =>
              write(() =>
                updateSession(
                  uid,
                  session,
                  session.pausedAt
                    ? {
                        pausedAt: null,
                        pausedMs:
                          session.pausedMs + Date.now() - session.pausedAt,
                      }
                    : { pausedAt: Date.now() },
                ),
              )
            }
          >
            {session.pausedAt ? <Play size={16} /> : <Pause size={16} />}{" "}
            {session.pausedAt ? "Resume" : "Pause"}
          </button>
        )}
      </div>
      {!finished && (
        <div className="restTimer" role="timer" aria-label="Rest timer">
          <Timer size={18} />
          <div>
            <strong>{rest > 0 ? clockText(rest) : "Ready when you are"}</strong>
            <span>
              {rest > 0
                ? "Rest between sets"
                : "Rest starts when you log a set"}
            </span>
          </div>
          {rest > 0 && (
            <button
              className="textButton"
              disabled={foreign}
              onClick={() =>
                write(() => updateSession(uid, session, { restEndsAt: null }))
              }
            >
              Skip rest
            </button>
          )}
          <div className="restAlertToggles">
            <label className="restAlertToggle">
              <input
                type="checkbox"
                checked={canVibrate && restAlert.vibrate}
                disabled={!canVibrate}
                onChange={(event) =>
                  changeRestAlert({
                    ...restAlert,
                    vibrate: event.target.checked,
                  })
                }
              />
              {canVibrate ? "Vibrate" : "Vibrate (not supported)"}
            </label>
            <label className="restAlertToggle">
              <input
                type="checkbox"
                checked={restAlert.sound}
                onChange={(event) => {
                  if (event.target.checked) primeRestSound();
                  changeRestAlert({
                    ...restAlert,
                    sound: event.target.checked,
                  });
                }}
              />
              Sound
            </label>
            <label className="restAlertToggle">
              <input
                type="checkbox"
                checked={canSpeak && restAlert.voice}
                disabled={!canSpeak}
                onChange={(event) =>
                  changeRestAlert({
                    ...restAlert,
                    voice: event.target.checked,
                  })
                }
              />
              {canSpeak ? "Voice" : "Voice (not supported)"}
            </label>
          </div>
        </div>
      )}
      {supersetGroups(exercises.rows).map((group) => {
        const items = group.map((exercise, position) => {
          const next = group[position + 1];
          const progression = suggestNextWeight(
            previousSets.get(exercise.catalogId) ?? [],
            exercise,
            session.unit,
          );
          const catalogExercise = findCatalogExercise(exercise.catalogId);
          return (
            <section className="sessionExercise" key={exercise.id}>
              <h2>
                {catalogExercise ? (
                  <button
                    type="button"
                    className="exerciseNameButton"
                    onClick={(event) =>
                      setOpened({
                        exercise: catalogExercise,
                        trigger: event.currentTarget,
                      })
                    }
                  >
                    {exercise.name}
                  </button>
                ) : (
                  exercise.name
                )}
              </h2>
              {/* We have no rights to the reference app's instructions or videos, so this links to a public search. */}
              {!exerciseContent(exercise.catalogId) && (
                <a
                  className="howToLink"
                  href={howToUrl(exercise.name)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`How to do it: ${exercise.name} (opens YouTube search)`}
                >
                  How to do it
                </a>
              )}
              <p className="hint">
                {exercise.targetSets} sets · {exercise.targetReps} reps ·{" "}
                {next
                  ? `No rest — next: ${next.name}`
                  : `${exercise.restSeconds}s rest`}
              </p>
              {!finished && progression && (
                <p className="progressionHint">
                  {progressionText(
                    progression,
                    exercise.targetReps,
                    session.unit,
                  )}
                </p>
              )}
              {finished ? (
                <ul className="historySets">
                  {completed
                    .filter((set) => set.exerciseId === exercise.id)
                    .sort((a, b) => a.index - b.index)
                    .map((set) => (
                      <li key={set.id}>
                        <span>Set {set.index + 1}</span>
                        <strong>
                          {displayWeight(set.weightKg, session.unit)}{" "}
                          {session.unit} × {set.reps} reps
                        </strong>
                        <CheckMark />
                      </li>
                    ))}
                  {!completed.some((set) => set.exerciseId === exercise.id) && (
                    <li>No sets logged</li>
                  )}
                </ul>
              ) : (
                <>
                  <div className="setLabels">
                    <span>Set</span>
                    <span>Previous</span>
                    <span>Weight ({session.unit})</span>
                    <span>Reps</span>
                    <span>Log</span>
                  </div>
                  {Array.from({ length: exercise.targetSets }, (_, index) => (
                    <SetRow
                      key={`${exercise.id}_${index}`}
                      index={index}
                      targetReps={exercise.targetReps}
                      unit={session.unit}
                      previous={previousSets
                        .get(exercise.catalogId)
                        ?.find((set) => set.index === index)}
                      disabled={
                        foreign || session.pausedAt !== null || sets.loading
                      }
                      saved={sets.rows.find(
                        (set) => set.id === `${exercise.id}_${index}`,
                      )}
                      onSave={(weightKg, reps) => {
                        if (restAlert.sound) primeRestSound();
                        write(() =>
                          saveSet(
                            uid,
                            session,
                            exercise,
                            {
                              id: `${exercise.id}_${index}`,
                              exerciseId: exercise.id,
                              index,
                              weightKg,
                              reps,
                              completed: true,
                              deviceId,
                              writerVersion: session.writerVersion,
                            },
                            !next || index >= next.targetSets,
                          ),
                        );
                      }}
                    />
                  ))}
                </>
              )}
            </section>
          );
        });
        if (group.length === 1)
          return <Fragment key={group[0].id}>{items}</Fragment>;
        return (
          <section
            className="supersetGroup"
            key={group[0].id}
            aria-label={`Superset: ${group.map((exercise) => exercise.name).join(", ")}`}
          >
            <p className="supersetBadge">Superset</p>
            {items}
          </section>
        );
      })}
      {!finished && (
        <div className="finishActions">
          <button
            disabled={
              foreign || !completed.length || sets.loading || exercises.loading
            }
            onClick={() => finish("completed")}
          >
            Finish workout
            <ArrowRight size={18} />
          </button>
          {discarding ? (
            <div className="notice">
              <p>
                Discard this workout? It will stay marked as discarded in
                history.
              </p>
              <button className="secondary" onClick={() => finish("discarded")}>
                Confirm discard
              </button>
              <button
                className="textButton"
                onClick={() => setDiscarding(false)}
              >
                Keep working out
              </button>
            </div>
          ) : (
            <button
              className="textButton"
              disabled={foreign}
              onClick={() => setDiscarding(true)}
            >
              Discard workout
            </button>
          )}
        </div>
      )}
    </>
  );
}
function progressionText(
  progression: Progression,
  targetReps: number,
  unit: Unit,
): string {
  const weight = displayWeight(progression.weightKg, unit);
  return progression.reason === "increase"
    ? `Next: try ${weight} ${unit} — you hit ${targetReps} reps on every set last time.`
    : `Next: stay at ${weight} ${unit} until every set reaches ${targetReps} reps.`;
}
function CheckMark() {
  return (
    <span className="completionMark" aria-label="Logged">
      ✓
    </span>
  );
}
