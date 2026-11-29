import { deleteDoc, doc, setDoc } from "firebase/firestore";
import { lbToKg } from "../../domain/foodLog";
import type { NutritionSettings } from "../../domain/nutritionTargets";
import { validateWeightEntry, type WeightEntry } from "../../domain/weight";
import type { Unit } from "../../domain/workout";
import { useRows, type LiveRows } from "../../lib/data";
import { getDatabase } from "../../lib/firebase";
import { assertWritable, trackWrite } from "../../lib/recovery";
import { saveNutritionSettings } from "../food/api";

/** All logged weights, oldest first. One document per day, so a year is about 365 rows. */
export function useWeights(uid: string): LiveRows<WeightEntry> {
  return useRows<WeightEntry>(`users/${uid}/weights`, "date");
}

/** What a typed number means in kg. Pounds are rounded to 0.1 kg, as the nutrition setup does. */
export function toKg(value: number, unit: Unit): number {
  return unit === "lb" ? lbToKg(value) : Math.round(value * 10) / 10;
}

/**
 * Saves the weight for `date`, replacing that day's entry and keeping its `createdAt` when known.
 * When this is the newest weight and nutrition is set up, the targets' weight follows it;
 * `targetsUpdated` says whether that write was made.
 */
export function saveWeight(
  uid: string,
  date: string,
  kg: number,
  weights: WeightEntry[],
  nutrition: NutritionSettings | null,
): { entry: WeightEntry; write: Promise<unknown>; targetsUpdated: boolean } {
  const now = Date.now();
  const createdAt = weights.find((row) => row.date === date)?.createdAt ?? now;
  const entry: WeightEntry = {
    date,
    kg,
    createdAt,
    updatedAt: Math.max(now, createdAt),
  };
  validateWeightEntry(entry);
  const path = `users/${uid}/weights/${date}`;
  const value = { createdAt, date, kg, updatedAt: entry.updatedAt };
  const writes: Promise<unknown>[] = [
    trackWrite(uid, [{ path, expected: value }], () =>
      setDoc(doc(getDatabase(), path), value),
    ),
  ];
  // A weight logged for an earlier day must not replace the current one.
  const newest = weights.every((row) => row.date <= date);
  const targetsUpdated = Boolean(
    nutrition && newest && nutrition.weightKg !== kg,
  );
  if (nutrition && targetsUpdated)
    writes.push(saveNutritionSettings(uid, { ...nutrition, weightKg: kg }));
  return { entry, write: Promise.all(writes), targetsUpdated };
}

// Deletes carry no recovery receipt: a receipt expects the document to exist.
export async function deleteWeight(uid: string, date: string): Promise<void> {
  assertWritable();
  await deleteDoc(doc(getDatabase(), "users", uid, "weights", date));
}

/** Writes resolve when the server confirms, which can be much later offline; a rejection reaches the app's error banner. */
export function reportFailure(write: Promise<unknown>): void {
  write.catch((cause: unknown) =>
    window.dispatchEvent(
      new CustomEvent("workout-write-error", {
        detail:
          cause instanceof Error
            ? `Could not save weight: ${cause.message}`
            : "Could not save weight.",
      }),
    ),
  );
}
