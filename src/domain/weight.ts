import { kgToLb } from "./foodLog";
import { isDateKey } from "./nutrition";

// Same limits as firestore.rules.
export const minWeightKg = 20;
export const maxWeightKg = 400;

/** One body weight per local day; the document id is the date. */
export interface WeightEntry {
  date: string;
  kg: number;
  createdAt: number;
  updatedAt: number;
}

/** Throws on the first problem, using the same limits as firestore.rules. */
export function validateWeightEntry(entry: WeightEntry): void {
  if (!isDateKey(entry.date)) throw new Error("The date is not valid.");
  if (
    typeof entry.kg !== "number" ||
    !(entry.kg >= minWeightKg && entry.kg <= maxWeightKg)
  )
    throw new Error(
      `Enter a weight from ${minWeightKg} to ${maxWeightKg} kg (${Math.round(kgToLb(minWeightKg))} to ${Math.round(kgToLb(maxWeightKg))} lb).`,
    );
  for (const time of [entry.createdAt, entry.updatedAt])
    if (!Number.isSafeInteger(time) || time < 0)
      throw new Error("The save time is not valid.");
  if (entry.updatedAt < entry.createdAt)
    throw new Error("The update time is before the creation time.");
}
