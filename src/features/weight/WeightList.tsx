import { useState, type FormEvent } from "react";
import { dayLabel, kgToLb } from "../../domain/foodLog";
import { dateKey } from "../../domain/nutrition";
import type { NutritionSettings } from "../../domain/nutritionTargets";
import { weightText } from "../../domain/trends";
import type { WeightEntry } from "../../domain/weight";
import type { Unit } from "../../domain/workout";
import { deleteWeight, reportFailure, saveWeight, toKg } from "./api";
import "./weight.css";

const shownAtFirst = 30;

function WeightRow({
  uid,
  entry,
  weights,
  unit,
  nutrition,
}: {
  uid: string;
  entry: WeightEntry;
  weights: WeightEntry[];
  unit: Unit;
  nutrition: NutritionSettings | null;
}) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const label = dayLabel(entry.date, dateKey(new Date()));

  function save(event: FormEvent) {
    event.preventDefault();
    try {
      if (typed.trim() === "") throw new Error("Enter your weight.");
      const saved = saveWeight(
        uid,
        entry.date,
        toKg(Number(typed), unit),
        weights,
        nutrition,
      );
      reportFailure(saved.write);
      setEditing(false);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save.");
    }
  }

  if (editing)
    return (
      <li>
        <form className="weightEdit" onSubmit={save}>
          <label>
            {label} ({unit})
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min={0}
              autoFocus
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
          </label>
          <button type="submit">Save</button>
          <button
            type="button"
            className="secondary"
            onClick={() => setEditing(false)}
          >
            Cancel
          </button>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </form>
      </li>
    );

  return (
    <li className="weightItem">
      <span>{label}</span>
      <strong>{weightText(entry.kg, unit)}</strong>
      <button
        type="button"
        className="secondary"
        aria-label={`Edit weight for ${label}`}
        onClick={() => {
          setTyped(String(unit === "lb" ? kgToLb(entry.kg) : entry.kg));
          setEditing(true);
        }}
      >
        Edit
      </button>
      {confirming ? (
        <button
          type="button"
          className="danger"
          autoFocus
          aria-label={`Confirm delete weight for ${label}`}
          onClick={() => reportFailure(deleteWeight(uid, entry.date))}
        >
          Confirm
        </button>
      ) : (
        <button
          type="button"
          className="secondary"
          aria-label={`Delete weight for ${label}`}
          onClick={() => setConfirming(true)}
        >
          Delete
        </button>
      )}
    </li>
  );
}

/** Every logged weight, newest first, with edit and delete. */
export function WeightList({
  uid,
  weights,
  unit,
  nutrition,
}: {
  uid: string;
  weights: WeightEntry[];
  unit: Unit;
  nutrition: NutritionSettings | null;
}) {
  const [all, setAll] = useState(false);
  const newestFirst = [...weights].reverse();
  const shown = all ? newestFirst : newestFirst.slice(0, shownAtFirst);
  return (
    <section className="foodCard" aria-label="Logged weights">
      <h2>Logged weights</h2>
      <ul className="weightList">
        {shown.map((entry) => (
          <WeightRow
            key={entry.date}
            uid={uid}
            entry={entry}
            weights={weights}
            unit={unit}
            nutrition={nutrition}
          />
        ))}
      </ul>
      {!all && newestFirst.length > shownAtFirst && (
        <button
          type="button"
          className="secondary"
          onClick={() => setAll(true)}
        >
          Show all {newestFirst.length}
        </button>
      )}
    </section>
  );
}
