import { useState, type FormEvent } from "react";
import { SyncStatus } from "../../components/SyncStatus";
import { dayLabel, kgToLb } from "../../domain/foodLog";
import { dateKey } from "../../domain/nutrition";
import type { NutritionSettings } from "../../domain/nutritionTargets";
import { weightText } from "../../domain/trends";
import { readDefaultUnit } from "../settings/preferences";
import { reportFailure, saveWeight, toKg, useWeights } from "./api";
import "./weight.css";

/** Logs the body weight for one day; logging again that day replaces it. */
export function LogWeight({
  uid,
  date,
  nutrition,
}: {
  uid: string;
  date: string;
  nutrition: NutritionSettings | null;
}) {
  const [unit] = useState(readDefaultUnit);
  const weights = useWeights(uid);
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  // The box starts with that day's weight, or the latest earlier one.
  const shown = [...weights.rows].reverse().find((row) => row.date <= date);
  const prefill = shown
    ? String(unit === "lb" ? kgToLb(shown.kg) : shown.kg)
    : "";
  const value = typed ?? prefill;

  function submit(event: FormEvent) {
    event.preventDefault();
    setStatus("");
    const amount = Number(value);
    try {
      if (value.trim() === "") throw new Error("Enter your weight.");
      // Without the saved weights we cannot tell whether this is the newest day.
      if (weights.loading)
        throw new Error("Your weights are still loading. Try again.");
      const kg = toKg(amount, unit);
      const saved = saveWeight(uid, date, kg, weights.rows, nutrition);
      reportFailure(saved.write);
      setTyped(null);
      setError("");
      setStatus(
        `Saved ${weightText(kg, unit)} · ${dayLabel(date, dateKey(new Date()))}.${saved.targetsUpdated ? " Your daily targets now use this weight." : ""}`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save.");
    }
  }

  return (
    <form className="foodCard weightCard" onSubmit={submit}>
      <h2>Body weight</h2>
      <div className="weightRow">
        <label>
          Weight ({unit})
          <input
            type="number"
            inputMode="decimal"
            step="0.1"
            min={0}
            value={value}
            onChange={(event) => setTyped(event.target.value)}
          />
        </label>
        <button type="submit">Save weight</button>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {status && <p role="status">{status}</p>}
      <SyncStatus states={[weights]} loadingText="Loading weights…" />
      {nutrition && (
        <p className="hint">
          The newest weight sets the weight your daily targets are calculated
          from.
        </p>
      )}
    </form>
  );
}
