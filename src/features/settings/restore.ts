import {
  collection,
  doc,
  getDocFromServer,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentReference,
} from "firebase/firestore";
import { deviceId, getDatabase } from "../../lib/firebase";
import { assertWritable } from "../../lib/recovery";
import type {
  LoggedSet,
  Routine,
  RoutineExercise,
  Session,
} from "../../domain/workout";
import {
  validateEntry,
  validateRecipe,
  type FoodEntry,
  type Recipe,
} from "../../domain/nutrition";
import { validateNutritionSettings } from "../../domain/nutritionTargets";
import { validateWeightEntry, type WeightEntry } from "../../domain/weight";
import { backupVersion, type Backup, type NutritionBackup } from "./backup";

const maxTime = Number.MAX_SAFE_INTEGER;
const maxExercises = 50;

type Fields = Record<string, unknown>;

const idPattern = /^[A-Za-z0-9_-]{1,128}$/;
const timeoutMs = 30_000;

// Paths echo untrusted keys, so keep error messages short.
function clip(value: string): string {
  return value.length > 80 ? `${value.slice(0, 80)}…` : value;
}

function fail(path: string, problem: string): never {
  throw new Error(`${clip(path)}: ${problem}`);
}

/** Ids become Firestore path segments, so they cannot contain "/" or look like reserved `__x__` names. */
function docId(fields: Fields, key: string, path: string): string {
  const value = fields[key];
  if (
    typeof value !== "string" ||
    !idPattern.test(value) ||
    /^__.*__$/.test(value)
  )
    fail(`${path}.${key}`, "must be 1–128 letters, digits, - or _");
  return value;
}

export function withTimeout(
  work: Promise<unknown>,
  message = "Connection lost. Run the restore again to continue.",
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  return Promise.race([work, timeout])
    .then(() => undefined)
    .finally(() => clearTimeout(timer));
}

function object(value: unknown, path: string, keys: string[]): Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    fail(path, "must be an object");
  for (const key of Object.keys(value))
    if (!keys.includes(key)) fail(`${path}.${key}`, "is not a known field");
  return value as Fields;
}

function list(value: unknown, path: string, max?: number): unknown[] {
  if (!Array.isArray(value)) return fail(path, "must be a list");
  if (max !== undefined && value.length > max)
    fail(path, `can hold at most ${max} items`);
  return value;
}

function text(fields: Fields, key: string, path: string, max: number): string {
  const value = fields[key];
  if (typeof value !== "string" || !value.trim() || value.length > max)
    fail(`${path}.${key}`, `must be text of 1–${max} characters`);
  return value;
}

function whole(
  fields: Fields,
  key: string,
  path: string,
  min: number,
  max: number,
): number {
  const value = fields[key];
  if (
    !Number.isInteger(value) ||
    Object.is(value, -0) ||
    (value as number) < min ||
    (value as number) > max
  )
    fail(`${path}.${key}`, `must be a whole number from ${min} to ${max}`);
  return value as number;
}

function nullableTime(
  fields: Fields,
  key: string,
  path: string,
): number | null {
  return fields[key] === null ? null : whole(fields, key, path, 0, maxTime);
}

function unit(fields: Fields, path: string): Routine["unit"] {
  if (fields.unit !== "kg" && fields.unit !== "lb")
    fail(`${path}.unit`, 'must be "kg" or "lb"');
  return fields.unit;
}

function parseRoutine(value: unknown, path: string): Routine {
  const f = object(value, path, [
    "id",
    "name",
    "unit",
    "createdAt",
    "updatedAt",
  ]);
  const routine: Routine = {
    id: docId(f, "id", path),
    name: text(f, "name", path, 160),
    unit: unit(f, path),
    createdAt: whole(f, "createdAt", path, 0, maxTime),
    updatedAt: whole(f, "updatedAt", path, 0, maxTime),
  };
  if (routine.updatedAt < routine.createdAt)
    fail(`${path}.updatedAt`, "must not be before createdAt");
  return routine;
}

function parseExercises(value: unknown, path: string): RoutineExercise[] {
  const items = list(value, path, maxExercises);
  if (!items.length) fail(path, "needs at least 1 exercise");
  const ids = new Set<string>();
  return items.map((item, position) => {
    const at = `${path}[${position}]`;
    const f = object(item, at, [
      "id",
      "catalogId",
      "name",
      "order",
      "targetSets",
      "targetReps",
      "restSeconds",
      "supersetWithNext",
    ]);
    const exercise: RoutineExercise = {
      id: docId(f, "id", at),
      catalogId: text(f, "catalogId", at, 128),
      name: text(f, "name", at, 160),
      order: whole(f, "order", at, 0, maxExercises - 1),
      targetSets: whole(f, "targetSets", at, 1, 20),
      targetReps: whole(f, "targetReps", at, 1, 1000),
      restSeconds: whole(f, "restSeconds", at, 0, 3600),
    };
    if ("supersetWithNext" in f) {
      if (typeof f.supersetWithNext !== "boolean")
        fail(`${at}.supersetWithNext`, "must be true or false");
      exercise.supersetWithNext = f.supersetWithNext;
    }
    if (ids.has(exercise.id)) fail(`${at}.id`, "is used twice");
    ids.add(exercise.id);
    return exercise;
  });
}

function parseSession(value: unknown, path: string): Session {
  const f = object(value, path, [
    "id",
    "routineId",
    "name",
    "unit",
    "status",
    "startedAt",
    "endedAt",
    "pausedAt",
    "pausedMs",
    "restEndsAt",
    "deviceId",
    "writerVersion",
  ]);
  if (
    f.status !== "active" &&
    f.status !== "completed" &&
    f.status !== "discarded"
  )
    fail(`${path}.status`, 'must be "active", "completed" or "discarded"');
  const session: Session = {
    id: docId(f, "id", path),
    routineId: text(f, "routineId", path, 128),
    name: text(f, "name", path, 160),
    unit: unit(f, path),
    status: f.status,
    startedAt: whole(f, "startedAt", path, 0, maxTime),
    endedAt: nullableTime(f, "endedAt", path),
    pausedAt: nullableTime(f, "pausedAt", path),
    pausedMs: whole(f, "pausedMs", path, 0, maxTime),
    restEndsAt: nullableTime(f, "restEndsAt", path),
    deviceId: text(f, "deviceId", path, 128),
    writerVersion: whole(f, "writerVersion", path, 0, 1_000_000),
  };
  if (session.pausedAt !== null && session.pausedAt < session.startedAt)
    fail(`${path}.pausedAt`, "must not be before startedAt");
  if (session.status === "active") {
    if (session.endedAt !== null)
      fail(`${path}.endedAt`, "must be null for an active workout");
  } else {
    if (session.endedAt === null || session.endedAt < session.startedAt)
      fail(`${path}.endedAt`, "must not be before startedAt");
    if (session.pausedAt !== null || session.restEndsAt !== null)
      fail(path, "a finished workout cannot be paused or resting");
  }
  return session;
}

function parseSets(
  value: unknown,
  path: string,
  exercises: RoutineExercise[],
): LoggedSet[] {
  const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const ids = new Set<string>();
  return list(value, path).map((item, position) => {
    const at = `${path}[${position}]`;
    const f = object(item, at, [
      "id",
      "exerciseId",
      "index",
      "weightKg",
      "reps",
      "completed",
      "deviceId",
      "writerVersion",
    ]);
    const exerciseId = docId(f, "exerciseId", at);
    const target = byId.get(exerciseId);
    if (!target) fail(`${at}.exerciseId`, "is not an exercise of this workout");
    const index = whole(f, "index", at, 0, target.targetSets - 1);
    const set: LoggedSet = {
      id: text(f, "id", at, 256),
      exerciseId,
      index,
      weightKg: 0,
      reps: whole(f, "reps", at, 1, 1000),
      completed: false,
      deviceId: text(f, "deviceId", at, 128),
      writerVersion: whole(f, "writerVersion", at, 0, 1_000_000),
    };
    if (set.id !== `${exerciseId}_${index}`)
      fail(`${at}.id`, `must be ${exerciseId}_${index}`);
    if (ids.has(set.id)) fail(`${at}.id`, "is used twice");
    ids.add(set.id);
    const weight = f.weightKg;
    if (
      typeof weight !== "number" ||
      !Number.isFinite(weight) ||
      weight < 0 ||
      Object.is(weight, -0) ||
      weight > 2000
    )
      fail(`${at}.weightKg`, "must be a number from 0 to 2000");
    if (typeof f.completed !== "boolean")
      fail(`${at}.completed`, "must be true or false");
    set.weightKg = weight;
    set.completed = f.completed;
    return set;
  });
}

/** Validates untrusted backup text field by field; the error names the first problem. */
export function parseBackup(raw: string): Backup {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  const f = object(json, "backup", [
    "app",
    "version",
    "exportedAt",
    "routines",
    "sessions",
    "nutrition",
    "weights",
  ]);
  if (f.app !== "gym-workout-tracker")
    fail("backup.app", 'must be "gym-workout-tracker"');
  if (f.version !== backupVersion)
    fail("backup.version", `must be ${backupVersion}`);
  if (typeof f.exportedAt !== "string")
    fail("backup.exportedAt", "must be text");
  const routineIds = new Set<string>();
  const routines = list(f.routines, "routines").map((item, position) => {
    const path = `routines[${position}]`;
    const f = object(item, path, ["routine", "exercises"]);
    const routine = parseRoutine(f.routine, `${path}.routine`);
    if (routineIds.has(routine.id)) fail(`${path}.routine.id`, "is used twice");
    routineIds.add(routine.id);
    return {
      routine,
      exercises: parseExercises(f.exercises, `${path}.exercises`),
    };
  });
  const sessionIds = new Set<string>();
  const sessions = list(f.sessions, "sessions").map((item, position) => {
    const path = `sessions[${position}]`;
    const f = object(item, path, ["session", "exercises", "sets"]);
    const session = parseSession(f.session, `${path}.session`);
    if (sessionIds.has(session.id)) fail(`${path}.session.id`, "is used twice");
    sessionIds.add(session.id);
    const exercises = parseExercises(f.exercises, `${path}.exercises`);
    return {
      session,
      exercises,
      sets: parseSets(f.sets, `${path}.sets`, exercises),
    };
  });
  return {
    app: "gym-workout-tracker",
    version: backupVersion,
    exportedAt: f.exportedAt,
    routines,
    sessions,
    ...(f.nutrition === undefined
      ? {}
      : { nutrition: parseNutrition(f.nutrition) }),
    ...(f.weights === undefined ? {} : { weights: parseWeights(f.weights) }),
  };
}

function parseWeights(raw: unknown): WeightEntry[] {
  const dates = new Set<string>();
  return list(raw, "weights", maxNutritionRows).map((item, position) => {
    const path = `weights[${position}]`;
    const fields = object(item, path, ["date", "kg", "createdAt", "updatedAt"]);
    const entry = checked<WeightEntry>(fields, path, validateWeightEntry);
    if (dates.has(entry.date)) fail(`${path}.date`, "is used twice");
    dates.add(entry.date);
    return entry;
  });
}

const maxNutritionRows = 100_000;

/** Runs a domain validator and prefixes its message with where the bad row is. */
function checked<T>(value: unknown, path: string, validate: (v: T) => void): T {
  try {
    validate(value as T);
  } catch (cause) {
    fail(path, cause instanceof Error ? cause.message : "is invalid");
  }
  return value as T;
}

function parseNutrition(raw: unknown): NutritionBackup {
  const f = object(raw, "nutrition", ["settings", "entries", "recipes"]);
  let settings: NutritionBackup["settings"] = null;
  if (f.settings !== null) {
    const fields = object(f.settings, "nutrition.settings", [
      "sex",
      "birthYear",
      "heightCm",
      "weightKg",
      "activity",
      "goal",
      "rate",
      "targets",
      "updatedAt",
    ]);
    // A backup is a record of the past, so the age check uses the year it was exported.
    settings = checked(fields, "nutrition.settings", (value) =>
      validateNutritionSettings(
        value as NonNullable<NutritionBackup["settings"]>,
        new Date(),
      ),
    ) as NutritionBackup["settings"];
    whole(fields, "updatedAt", "nutrition.settings", 0, maxTime);
  }
  const rows = <T extends { id: string }>(
    value: unknown,
    name: string,
    keys: string[],
    validate: (row: T) => void,
  ): T[] => {
    const ids = new Set<string>();
    return list(value, `nutrition.${name}`, maxNutritionRows).map(
      (item, position) => {
        const path = `nutrition.${name}[${position}]`;
        const fields = object(item, path, keys);
        const id = docId(fields, "id", path);
        if (ids.has(id)) fail(`${path}.id`, "is used twice");
        ids.add(id);
        return checked<T>(fields, path, validate);
      },
    );
  };
  return {
    settings,
    entries: rows<FoodEntry>(
      f.entries,
      "entries",
      [
        "id",
        "date",
        "meal",
        "name",
        "source",
        "ref",
        "grams",
        "servings",
        "nutrients",
        "createdAt",
      ],
      validateEntry,
    ),
    recipes: rows<Recipe>(
      f.recipes,
      "recipes",
      [
        "id",
        "name",
        "ingredients",
        "cookedWeightG",
        "servings",
        "per100g",
        "updatedAt",
      ],
      validateRecipe,
    ),
  };
}

export interface RestoreResult {
  routinesRestored: number;
  routinesExisting: number;
  sessionsRestored: number;
  sessionsExisting: number;
  sessionsActive: number;
  nutritionSettingsRestored: boolean;
  entriesRestored: number;
  entriesExisting: number;
  recipesRestored: number;
  recipesExisting: number;
  weightsRestored: number;
  weightsExisting: number;
}

export function restorableSessions(backup: Backup): Backup["sessions"] {
  return backup.sessions.filter(
    ({ session }) =>
      session.status === "completed" || session.status === "discarded",
  );
}

/**
 * Adds routines and finished workouts the account does not have yet; nothing is overwritten or deleted.
 * Online only: it reads and writes against the server and awaits every batch, so a failure surfaces here
 * instead of leaving queued offline writes and recovery receipts for thousands of documents.
 */
export async function restoreBackup(
  uid: string,
  backup: Backup,
  onProgress?: (done: number, total: number) => void,
): Promise<RestoreResult> {
  assertWritable();
  if (!navigator.onLine)
    throw new Error("Reconnect before restoring a backup.");
  const db = getDatabase();
  const result: RestoreResult = {
    routinesRestored: 0,
    routinesExisting: 0,
    sessionsRestored: 0,
    sessionsExisting: 0,
    sessionsActive: 0,
    nutritionSettingsRestored: false,
    entriesRestored: 0,
    entriesExisting: 0,
    recipesRestored: 0,
    recipesExisting: 0,
    weightsRestored: 0,
    weightsExisting: 0,
  };
  const sessions = restorableSessions(backup);
  result.sessionsActive = backup.sessions.length - sessions.length;
  const nutrition = backup.nutrition;
  const total =
    backup.routines.length +
    sessions.length +
    (nutrition ? nutrition.entries.length + nutrition.recipes.length + 1 : 0) +
    (backup.weights?.length ?? 0);
  let done = 0;
  onProgress?.(done, total);

  for (const { routine, exercises } of backup.routines) {
    const ref = doc(db, "users", uid, "routines", routine.id);
    if ((await getDocFromServer(ref)).exists()) {
      result.routinesExisting++;
    } else {
      const batch = writeBatch(db);
      batch.set(ref, routine);
      for (const exercise of exercises)
        batch.set(doc(collection(ref, "exercises"), exercise.id), exercise);
      await withTimeout(batch.commit());
      result.routinesRestored++;
    }
    onProgress?.(++done, total);
  }

  for (const entry of sessions) {
    const ref = doc(db, "users", uid, "sessions", entry.session.id);
    const existing = await getDocFromServer(ref);
    if (existing.exists() && existing.data().status !== "restoring") {
      result.sessionsExisting++;
    } else {
      await writeSession(
        ref,
        entry,
        existing.exists() ? existing.data()?.deviceId : undefined,
      );
      result.sessionsRestored++;
    }
    onProgress?.(++done, total);
  }

  if (nutrition) {
    const settingsRef = doc(db, "users", uid, "settings", "nutrition");
    // The account's current profile wins over the backup's.
    if (nutrition.settings && !(await getDocFromServer(settingsRef)).exists()) {
      await withTimeout(setDoc(settingsRef, nutrition.settings));
      result.nutritionSettingsRestored = true;
    }
    onProgress?.(++done, total);
    for (const [name, rows] of [
      ["foodEntries", nutrition.entries],
      ["recipes", nutrition.recipes],
    ] as const) {
      const stats = await restoreMissing<{ id: string }>(
        db,
        uid,
        name,
        rows,
        (row) => row.id,
      );
      if (name === "foodEntries") {
        result.entriesRestored = stats.restored;
        result.entriesExisting = stats.existing;
      } else {
        result.recipesRestored = stats.restored;
        result.recipesExisting = stats.existing;
      }
      onProgress?.((done += rows.length), total);
    }
  }

  if (backup.weights) {
    const stats = await restoreMissing(
      db,
      uid,
      "weights",
      backup.weights,
      (row) => row.date,
    );
    result.weightsRestored = stats.restored;
    result.weightsExisting = stats.existing;
    onProgress?.(done + backup.weights.length, total);
  }
  return result;
}

/** Writes rows whose ids (a weight's id is its date) are missing from the server, 100 reads and one batch at a time. */
async function restoreMissing<T extends object>(
  db: ReturnType<typeof getDatabase>,
  uid: string,
  collectionName: string,
  rows: T[],
  idOf: (row: T) => string,
): Promise<{ restored: number; existing: number }> {
  let restored = 0;
  for (let start = 0; start < rows.length; start += 100) {
    const group = rows.slice(start, start + 100);
    const refs = group.map((row) =>
      doc(db, "users", uid, collectionName, idOf(row)),
    );
    const found = await Promise.all(refs.map((ref) => getDocFromServer(ref)));
    const batch = writeBatch(db);
    group.forEach((row, index) => {
      if (found[index].exists()) return;
      batch.set(refs[index], row);
      restored++;
    });
    if (found.some((snapshot) => !snapshot.exists()))
      await withTimeout(batch.commit());
  }
  return { restored, existing: rows.length - restored };
}

async function writeSession(
  ref: DocumentReference,
  entry: Backup["sessions"][number],
  resumedDeviceId: unknown,
): Promise<void> {
  const { session, exercises, sets } = entry;
  const resuming = resumedDeviceId !== undefined;
  // A resumed session keeps the device that created it; the rules tie each set to its parent's device.
  const owner = resuming ? resumedDeviceId : deviceId;
  if (typeof owner !== "string")
    throw new Error("Could not read the workout being restored.");
  if (!resuming) {
    const batch = writeBatch(getDatabase());
    batch.set(ref, {
      ...session,
      status: "restoring",
      deviceId: owner,
      writerVersion: 0,
    });
    for (const exercise of exercises)
      batch.set(doc(collection(ref, "exercises"), exercise.id), exercise);
    await withTimeout(batch.commit());
  }
  // One batch per exercise (at most 20 sets): each set write makes the rules read the parent
  // session and its exercise, and production caps a batch at 20 such document reads.
  for (const exercise of exercises) {
    const own = sets.filter((set) => set.exerciseId === exercise.id);
    if (!own.length) continue;
    const batch = writeBatch(getDatabase());
    for (const set of own)
      batch.set(doc(collection(ref, "sets"), set.id), {
        ...set,
        deviceId: owner,
        writerVersion: 0,
      });
    await withTimeout(batch.commit());
  }
  await withTimeout(updateDoc(ref, { status: session.status }));
}
