import { useState } from "react";
import { scaleEntry } from "../../domain/foodLog";
import {
  meals,
  type FoodEntry,
  type Meal,
  type Nutrients,
} from "../../domain/nutrition";
import {
  checkEntry,
  deleteFoodEntry,
  reportFailure,
  updateFoodEntry,
} from "./api";
import { closeDialog } from "./closeDialog";
import { FoodDialog } from "./FoodDialog";
import { mealNames } from "./mealNames";

const quickFields = [
  ["kcal", "Calories (kcal)"],
  ["protein_g", "Protein (g)"],
  ["carbs_g", "Carbs (g)"],
  ["fat_g", "Fat (g)"],
] as const;

function text(value: number | null | undefined): string {
  return typeof value === "number" ? String(value) : "";
}

export function EntryDialog({
  uid,
  entry,
  onClose,
}: {
  uid: string;
  entry: FoodEntry;
  onClose: () => void;
}) {
  const quick = entry.source === "quick";
  // The box shows the amount rounded to 0.1 g; only a change from that shown value rescales the entry.
  const shown = Math.round(entry.grams * 10) / 10;
  const [grams, setGrams] = useState(String(shown));
  const [meal, setMeal] = useState<Meal>(entry.meal);
  const [macros, setMacros] = useState(() =>
    quickFields.map(([key]) => text(entry.nutrients[key])),
  );
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const amount = Number(grams);
  const invalid = !quick && !(amount > 0 && amount <= 5000);

  function save(button: HTMLElement) {
    let next = entry;
    if (quick) {
      const nutrients: Nutrients = { ...entry.nutrients };
      quickFields.forEach(([key], index) => {
        const value = macros[index] ?? "";
        if (value.trim() === "") delete nutrients[key];
        else nutrients[key] = Number(value);
      });
      next = { ...entry, nutrients };
    } else if (amount !== shown) {
      next = scaleEntry(entry, amount);
    }
    const updated = { ...next, meal };
    try {
      checkEntry(updated);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save.");
      return;
    }
    reportFailure(updateFoodEntry(uid, updated));
    closeDialog(button);
  }

  return (
    <FoodDialog label={`Edit ${entry.name}`} onClose={onClose}>
      <h2>{entry.name}</h2>
      {quick ? (
        <div className="foodPair">
          {quickFields.map(([key, label], index) => (
            <label key={key}>
              {label}
              <input
                type="number"
                inputMode="decimal"
                min={0}
                value={macros[index]}
                onChange={(event) =>
                  setMacros(
                    macros.map((value, i) =>
                      i === index ? event.target.value : value,
                    ),
                  )
                }
              />
            </label>
          ))}
        </div>
      ) : (
        <label>
          Amount (g)
          <input
            type="number"
            inputMode="decimal"
            min={0}
            max={5000}
            value={grams}
            onChange={(event) => setGrams(event.target.value)}
          />
        </label>
      )}
      <label>
        Meal
        <select
          value={meal}
          onChange={(event) => setMeal(event.target.value as Meal)}
        >
          {meals.map((value) => (
            <option key={value} value={value}>
              {mealNames[value]}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="foodActions">
        <button
          type="button"
          disabled={invalid}
          onClick={(event) => save(event.currentTarget)}
        >
          Save
        </button>
        {confirming ? (
          <button
            type="button"
            className="danger"
            autoFocus
            onClick={(event) => {
              reportFailure(deleteFoodEntry(uid, entry.id));
              closeDialog(event.currentTarget);
            }}
          >
            Confirm delete
          </button>
        ) : (
          <button
            type="button"
            className="secondary"
            onClick={() => setConfirming(true)}
          >
            Delete
          </button>
        )}
        <button
          type="button"
          className="secondary"
          onClick={(event) => closeDialog(event.currentTarget)}
        >
          Cancel
        </button>
      </div>
    </FoodDialog>
  );
}
