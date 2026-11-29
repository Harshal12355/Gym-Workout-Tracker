import { Fragment, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  Link as LinkIcon,
  Trash2,
  Unlink,
} from "lucide-react";
import {
  doc,
  getDoc,
  getDocs,
  collection,
  orderBy,
  query,
} from "firebase/firestore";
import { getDatabase } from "../../lib/firebase";
import { CatalogPicker } from "../catalog/CatalogPicker";
import { saveRoutine } from "./api";
import {
  toUnit,
  type Routine,
  type RoutineExercise,
} from "../../domain/workout";
import { readDefaultUnit } from "../settings/preferences";
import { goalTargets, parseProfile, useProfile } from "../settings/profile";
export function RoutineEditor({ uid }: { uid: string }) {
  const { id } = useParams(),
    navigate = useNavigate();
  const [routine, setRoutine] = useState<Routine>(() => ({
    id: id ?? crypto.randomUUID(),
    name: "",
    unit: readDefaultUnit(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }));
  const [exercises, setExercises] = useState<RoutineExercise[]>([]),
    [removed, setRemoved] = useState<string[]>([]);
  const [loading, setLoading] = useState(Boolean(id)),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const saving = useRef(false);
  const loadedProfile = useProfile(uid);
  // Without a readable profile, fall back to the defaults rather than blocking edits.
  const profile = loadedProfile.error
    ? parseProfile(undefined)
    : loadedProfile.profile;
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    async function load() {
      try {
        const db = getDatabase(),
          [routineDoc, rows] = await Promise.all([
            getDoc(doc(db, "users", uid, "routines", id!)),
            getDocs(
              query(
                collection(db, "users", uid, "routines", id!, "exercises"),
                orderBy("order"),
              ),
            ),
          ]);
        if (!routineDoc.exists()) throw new Error("Routine not found.");
        if (!cancelled) {
          setRoutine(routineDoc.data() as Routine);
          setExercises(rows.docs.map((row) => row.data() as RoutineExercise));
        }
      } catch (cause) {
        if (!cancelled)
          setError(
            cause instanceof Error ? cause.message : "Could not load routine.",
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [id, uid]);
  function change(
    index: number,
    field: "targetSets" | "targetReps" | "restSeconds",
    value: number,
  ) {
    setExercises((rows) =>
      rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  }
  function toggleSuperset(index: number) {
    setExercises((rows) =>
      rows.map((row, i) =>
        i === index ? { ...row, supersetWithNext: !row.supersetWithNext } : row,
      ),
    );
  }
  // Links belong to neighbouring pairs, so moving or removing an exercise unlinks the pairs it touched.
  function move(index: number, offset: number) {
    setExercises((rows) => {
      const copy = [...rows];
      [copy[index], copy[index + offset]] = [copy[index + offset], copy[index]];
      const first = Math.min(index, index + offset);
      return unlink(copy, [first - 1, first, first + 1]);
    });
  }
  function save() {
    if (saving.current) return;
    try {
      saving.current = true;
      setBusy(true);
      setError("");
      const savingPath = window.location.pathname;
      const pending = saveRoutine(
        uid,
        { ...routine, updatedAt: Date.now() },
        exercises.map((exercise, order) => ({ ...exercise, order })),
        removed,
      );
      // Stay here until server acknowledgment; session set logging itself remains available offline.
      void pending
        .then(() => {
          if (window.location.pathname === savingPath)
            navigate("/?tab=routines");
        })
        .catch((cause: Error) =>
          setError(`Could not save routine: ${cause.message}`),
        )
        .finally(() => {
          saving.current = false;
          setBusy(false);
        });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not save routine.",
      );
      saving.current = false;
      setBusy(false);
    }
  }
  if (loading) return <p role="status">Loading routine…</p>;
  return (
    <>
      <Link className="back" to="/?tab=routines">
        ← My routines
      </Link>
      <h1>{id ? "Edit routine" : "Create routine"}</h1>
      <p>Choose the work. Set your targets.</p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="editorColumns">
        <section>
          <div className="routineFields">
            <label>
              Routine name
              <input
                value={routine.name}
                maxLength={160}
                onChange={(event) =>
                  setRoutine({ ...routine, name: event.target.value })
                }
                placeholder="e.g. Upper body"
              />
            </label>
            <label>
              Weight unit
              <select
                value={routine.unit}
                onChange={(event) =>
                  setRoutine({ ...routine, unit: toUnit(event.target.value) })
                }
              >
                <option value="kg">Kilograms (kg)</option>
                <option value="lb">Pounds (lb)</option>
              </select>
            </label>
          </div>
          <h2>
            Selected exercises <span className="count">{exercises.length}</span>
          </h2>
          {!exercises.length && (
            <p className="hint">Add an exercise from the library to begin.</p>
          )}
          {exercises.map((exercise, index) => (
            <Fragment key={exercise.id}>
              <article className="target">
                <div className="targetHeading">
                  <h3>{exercise.name}</h3>
                  <div className="actions">
                    <button
                      className="iconButton"
                      aria-label={`Move ${exercise.name} up`}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp size={16} />
                    </button>
                    <button
                      className="iconButton"
                      aria-label={`Move ${exercise.name} down`}
                      disabled={index === exercises.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown size={16} />
                    </button>
                    <button
                      className="iconButton"
                      aria-label={`Remove ${exercise.name}`}
                      onClick={() => {
                        setRemoved([...removed, exercise.id]);
                        setExercises(
                          unlink(
                            exercises.filter((row) => row.id !== exercise.id),
                            [index - 1],
                          ),
                        );
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                <div className="targets">
                  {(["targetSets", "targetReps", "restSeconds"] as const).map(
                    (field, i) => (
                      <label key={field}>
                        {["Sets", "Reps", "Rest (sec)"][i]}
                        <input
                          aria-label={`${["Sets", "Reps", "Rest seconds"][i]} for ${exercise.name} ${index + 1}`}
                          type="number"
                          inputMode="numeric"
                          min={field === "restSeconds" ? 0 : 1}
                          max={
                            field === "targetSets"
                              ? 20
                              : field === "targetReps"
                                ? 1000
                                : 3600
                          }
                          value={
                            Number.isNaN(exercise[field]) ? "" : exercise[field]
                          }
                          onChange={(event) =>
                            change(
                              index,
                              field,
                              event.target.value === ""
                                ? NaN
                                : Number(event.target.value),
                            )
                          }
                        />
                      </label>
                    ),
                  )}
                </div>
              </article>
              {index < exercises.length - 1 && (
                <button
                  className="secondary supersetToggle"
                  aria-pressed={Boolean(exercise.supersetWithNext)}
                  aria-label={`Superset ${exercise.name} with ${exercises[index + 1].name}`}
                  onClick={() => toggleSuperset(index)}
                >
                  {exercise.supersetWithNext ? (
                    <LinkIcon size={16} />
                  ) : (
                    <Unlink size={16} />
                  )}
                  Superset
                </button>
              )}
            </Fragment>
          ))}
          <button
            className="saveRoutine"
            disabled={busy || !exercises.length || !routine.name.trim()}
            onClick={save}
          >
            {busy ? "Saving routine…" : "Save routine"}
          </button>
          {busy && (
            <p role="status" className="hint">
              Waiting for cloud confirmation. Reconnect if you are offline.
            </p>
          )}
        </section>
        <CatalogPicker
          uid={uid}
          profile={profile}
          onAdd={(exercise) => {
            if (exercises.length >= 50) {
              setError("A routine can contain up to 50 exercises.");
              return;
            }
            if (!profile) return;
            const targets = goalTargets[profile.goal];
            setExercises([
              ...exercises,
              {
                id: crypto.randomUUID(),
                catalogId: exercise.id,
                name: exercise.name,
                order: exercises.length,
                targetSets: 3,
                targetReps: targets.reps,
                restSeconds: targets.restSeconds,
              },
            ]);
          }}
        />
      </div>
    </>
  );
}

function unlink(
  rows: RoutineExercise[],
  positions: number[],
): RoutineExercise[] {
  return rows.map((row, position) =>
    positions.includes(position) && row.supersetWithNext
      ? { ...row, supersetWithNext: false }
      : row,
  );
}
