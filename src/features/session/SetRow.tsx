import { useState } from "react";
import { Check, Pencil } from "lucide-react";
import {
  displayWeight,
  weightInKg,
  validateSet,
  type LoggedSet,
  type Unit,
} from "../../domain/workout";
export function SetRow({
  index,
  targetReps,
  unit,
  saved,
  previous,
  disabled,
  onSave,
}: {
  index: number;
  targetReps: number;
  unit: Unit;
  saved?: LoggedSet;
  previous?: LoggedSet;
  disabled: boolean;
  onSave: (weightKg: number, reps: number) => void;
}) {
  const [weight, setWeight] = useState(
      saved ? String(displayWeight(saved.weightKg, unit)) : "",
    ),
    [reps, setReps] = useState(String(saved?.reps ?? targetReps));
  const [editing, setEditing] = useState(false),
    [error, setError] = useState("");
  const done = saved?.completed && !editing;
  function submit() {
    try {
      if (!weight.trim() || !reps.trim())
        throw new Error(
          "Enter a weight and repetitions. Use 0 for bodyweight.",
        );
      const kg = weightInKg(Number(weight), unit),
        count = Number(reps);
      validateSet(kg, count);
      onSave(kg, count);
      setEditing(false);
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Check these set values.",
      );
    }
  }
  return (
    <div className={done ? "setRow done" : "setRow"}>
      <span className="setNumber">{index + 1}</span>
      {previous ? (
        <button
          type="button"
          className="previousSet"
          disabled={disabled || Boolean(done)}
          aria-label={`Previous set ${index + 1}: ${displayWeight(previous.weightKg, unit)} × ${previous.reps}`}
          title={`Use ${displayWeight(previous.weightKg, unit)} ${unit} × ${previous.reps} reps`}
          onClick={() => {
            setWeight(String(displayWeight(previous.weightKg, unit)));
            setReps(String(previous.reps));
            setError("");
          }}
        >
          {displayWeight(previous.weightKg, unit)} × {previous.reps}
        </button>
      ) : (
        <span className="previousSet empty" aria-hidden="true">
          —
        </span>
      )}
      <input
        aria-label={`Weight for set ${index + 1}`}
        inputMode="decimal"
        type="number"
        min="0"
        step="any"
        value={done && saved ? displayWeight(saved.weightKg, unit) : weight}
        placeholder="0"
        disabled={disabled || Boolean(done)}
        onChange={(event) => setWeight(event.target.value)}
      />
      <input
        aria-label={`Reps for set ${index + 1}`}
        inputMode="numeric"
        type="number"
        min="1"
        max="1000"
        value={done && saved ? saved.reps : reps}
        disabled={disabled || Boolean(done)}
        onChange={(event) => setReps(event.target.value)}
      />
      <button
        className={done ? "iconButton completed" : "iconButton logSet"}
        disabled={disabled}
        aria-label={`${done ? "Edit" : "Log"} set ${index + 1}`}
        onClick={() =>
          done && saved
            ? (setWeight(String(displayWeight(saved.weightKg, unit))),
              setReps(String(saved.reps)),
              setEditing(true))
            : submit()
        }
      >
        {done ? <Pencil size={17} /> : <Check size={21} />}
      </button>
      {error && (
        <p className="setError error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
