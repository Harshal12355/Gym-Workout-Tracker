import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  cleanNutrients,
  validateEntry,
  validateRecipe,
  type FoodEntry,
  type Recipe,
} from "../../domain/nutrition";
import {
  validateNutritionSettings,
  type NutritionSettings,
} from "../../domain/nutritionTargets";
import type { LiveRows } from "../../lib/data";
import { getDatabase } from "../../lib/firebase";
import { assertWritable, trackWrite } from "../../lib/recovery";

export type NewFoodEntry = Omit<FoodEntry, "id" | "createdAt">;
export type NewRecipe = Omit<Recipe, "id" | "updatedAt"> & { id?: string };

// Recovery receipts compare with JSON.stringify, so nested maps are written in sorted key order.
function write(uid: string, path: string, value: Record<string, unknown>) {
  return trackWrite(uid, [{ path, expected: value }], () =>
    setDoc(doc(getDatabase(), path), value),
  );
}

export async function saveNutritionSettings(
  uid: string,
  settings: NutritionSettings,
): Promise<void> {
  validateNutritionSettings(settings, new Date());
  const { targets } = settings;
  await write(uid, `users/${uid}/settings/nutrition`, {
    activity: settings.activity,
    birthYear: settings.birthYear,
    goal: settings.goal,
    heightCm: settings.heightCm,
    rate: settings.rate ?? null,
    sex: settings.sex,
    targets: targets
      ? {
          carbs_g: targets.carbs_g,
          fat_g: targets.fat_g,
          kcal: targets.kcal,
          protein_g: targets.protein_g,
        }
      : null,
    updatedAt: Date.now(),
    weightKg: settings.weightKg,
  });
}

function normalizeEntry(entry: FoodEntry): FoodEntry {
  const value: FoodEntry = {
    ...entry,
    name: entry.name.trim(),
    nutrients: cleanNutrients(entry.nutrients),
  };
  // Firestore rejects undefined, and the rules treat an absent optional key as unset.
  if (value.servings === undefined) delete value.servings;
  validateEntry(value);
  return value;
}

/** Throws the same error a save would, without writing, so a screen can check a whole batch first. */
export function checkEntry(input: NewFoodEntry): void {
  normalizeEntry({ ...input, id: "check", createdAt: 0 });
}

async function writeEntry(uid: string, entry: FoodEntry): Promise<FoodEntry> {
  const value = normalizeEntry(entry);
  await write(
    uid,
    `users/${uid}/foodEntries/${value.id}`,
    value as unknown as Record<string, unknown>,
  );
  return value;
}

/** Logs a food. The id is created here and returned so the UI can edit or delete it. */
export function addFoodEntry(
  uid: string,
  input: NewFoodEntry,
): Promise<FoodEntry> {
  return writeEntry(uid, {
    ...input,
    id: crypto.randomUUID(),
    createdAt: Date.now(),
  });
}

/** Replaces an entry; `createdAt` must be the original value (the rules reject a change). */
export function updateFoodEntry(
  uid: string,
  entry: FoodEntry,
): Promise<FoodEntry> {
  return writeEntry(uid, entry);
}

// Deletes carry no recovery receipt: a receipt expects the document to exist.
export async function deleteFoodEntry(uid: string, id: string): Promise<void> {
  assertWritable();
  await deleteDoc(doc(getDatabase(), "users", uid, "foodEntries", id));
}

function normalizeRecipe(input: NewRecipe): Recipe {
  const recipe: Recipe = {
    ...input,
    id: input.id ?? crypto.randomUUID(),
    name: input.name.trim(),
    ingredients: input.ingredients.map((item) => ({
      fdcId: item.fdcId,
      grams: item.grams,
      name: item.name.trim(),
      ...(item.per100 && { per100: cleanNutrients(item.per100) }),
    })),
    per100g: cleanNutrients(input.per100g),
    updatedAt: Date.now(),
  };
  if (recipe.cookedWeightG === undefined) delete recipe.cookedWeightG;
  validateRecipe(recipe);
  return recipe;
}

/** Throws the same error a save would, without writing. */
export function checkRecipe(input: NewRecipe): void {
  normalizeRecipe(input);
}

export async function saveRecipe(
  uid: string,
  input: NewRecipe,
): Promise<Recipe> {
  const recipe = normalizeRecipe(input);
  await write(
    uid,
    `users/${uid}/recipes/${recipe.id}`,
    recipe as unknown as Record<string, unknown>,
  );
  return recipe;
}

export async function deleteRecipe(uid: string, id: string): Promise<void> {
  assertWritable();
  await deleteDoc(doc(getDatabase(), "users", uid, "recipes", id));
}

/**
 * Live entries for one local day, oldest first. Equality on `date` alone needs
 * no composite index; the sort happens here.
 */
export function useFoodEntries(uid: string, date: string): LiveRows<FoodEntry> {
  const source = `${uid}/${date}`;
  const empty: LiveRows<FoodEntry> = {
    rows: [],
    loading: true,
    pending: false,
    cached: true,
    error: "",
  };
  const [current, setCurrent] = useState(source);
  const [state, setState] = useState(empty);
  if (current !== source) {
    setCurrent(source);
    setState(empty);
  }
  useEffect(
    () =>
      onSnapshot(
        query(
          collection(getDatabase(), "users", uid, "foodEntries"),
          where("date", "==", date),
        ),
        { includeMetadataChanges: true },
        (snapshot) =>
          setState({
            rows: snapshot.docs
              .map((row) => row.data() as FoodEntry)
              .sort((a, b) => a.createdAt - b.createdAt),
            loading: false,
            pending: snapshot.metadata.hasPendingWrites,
            cached: snapshot.metadata.fromCache,
            error: "",
          }),
        (error) =>
          setState((previous) => ({
            ...previous,
            loading: false,
            error: error.message,
          })),
      ),
    [uid, date],
  );
  return state;
}

/** The newest entries across all days, for the Recent list. Sorting on one field needs no composite index. */
export function useRecentEntries(uid: string, count = 40): FoodEntry[] {
  const [state, setState] = useState<{ uid: string; rows: FoodEntry[] }>();
  useEffect(
    () =>
      onSnapshot(
        query(
          collection(getDatabase(), "users", uid, "foodEntries"),
          orderBy("createdAt", "desc"),
          limit(count),
        ),
        (snapshot) =>
          setState({
            uid,
            rows: snapshot.docs.map((row) => row.data() as FoodEntry),
          }),
        () => setState({ uid, rows: [] }),
      ),
    [uid, count],
  );
  return state?.uid === uid ? state.rows : [];
}

/**
 * Writes resolve only when the server confirms, which can be much later offline.
 * Screens move on once the write is queued and surface a rejection in the app's error banner.
 */
export function reportFailure(write: Promise<unknown>): void {
  write.catch((cause: unknown) =>
    window.dispatchEvent(
      new CustomEvent("workout-write-error", {
        detail:
          cause instanceof Error
            ? `Could not save food: ${cause.message}`
            : "Could not save food.",
      }),
    ),
  );
}
