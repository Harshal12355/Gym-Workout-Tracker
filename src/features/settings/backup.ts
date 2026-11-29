import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  type CollectionReference,
} from "firebase/firestore";
import { getDatabase } from "../../lib/firebase";
import type { FoodEntry, Recipe } from "../../domain/nutrition";
import type { NutritionSettings } from "../../domain/nutritionTargets";
import type { WeightEntry } from "../../domain/weight";
import type {
  LoggedSet,
  Routine,
  RoutineExercise,
  Session,
} from "../../domain/workout";

export const backupVersion = 1;

/** Exported for safekeeping; restore does not read it yet. Absent in older backups. */
export interface NutritionBackup {
  settings: (NutritionSettings & { updatedAt: number }) | null;
  entries: FoodEntry[];
  recipes: Recipe[];
}

export interface Backup {
  app: "gym-workout-tracker";
  version: typeof backupVersion;
  exportedAt: string;
  routines: { routine: Routine; exercises: RoutineExercise[] }[];
  sessions: {
    session: Session;
    exercises: RoutineExercise[];
    sets: LoggedSet[];
  }[];
  nutrition?: NutritionBackup;
  /** Absent in backups made before weight logging. */
  weights?: WeightEntry[];
}

export async function buildBackup(uid: string): Promise<Backup> {
  const db = getDatabase();
  const [routines, sessions, nutrition, weights] = await Promise.all([
    readRows<Routine>(collection(db, "users", uid, "routines")),
    readRows<Session>(collection(db, "users", uid, "sessions")),
    buildNutritionBackup(uid),
    readRows<WeightEntry>(collection(db, "users", uid, "weights")),
  ]);
  // A restore that stopped midway leaves a hidden "restoring" session; it is not a workout yet.
  const finished = sessions.filter((session) => session.status !== "restoring");
  const routineBackups = await Promise.all(
    routines.map(async (routine) => ({
      routine,
      exercises: sortExercises(
        await readRows<RoutineExercise>(
          collection(db, "users", uid, "routines", routine.id, "exercises"),
        ),
      ),
    })),
  );
  const sessionBackups = await Promise.all(
    finished.map(async (session) => {
      const sessionRef = doc(db, "users", uid, "sessions", session.id);
      const [exercises, sets] = await Promise.all([
        readRows<RoutineExercise>(collection(sessionRef, "exercises")),
        readRows<LoggedSet>(collection(sessionRef, "sets")),
      ]);
      return {
        session,
        exercises: sortExercises(exercises),
        sets: sets.sort(bySetPosition),
      };
    }),
  );
  return {
    app: "gym-workout-tracker",
    version: backupVersion,
    exportedAt: new Date().toISOString(),
    routines: routineBackups.sort(
      (a, b) => a.routine.createdAt - b.routine.createdAt,
    ),
    sessions: sessionBackups.sort(
      (a, b) => a.session.startedAt - b.session.startedAt,
    ),
    nutrition,
    weights: weights.sort((a, b) => a.date.localeCompare(b.date)),
  };
}

async function buildNutritionBackup(uid: string): Promise<NutritionBackup> {
  const db = getDatabase();
  const [settings, entries, recipes] = await Promise.all([
    getDocFromServer(doc(db, "users", uid, "settings", "nutrition")),
    readRows<FoodEntry>(collection(db, "users", uid, "foodEntries")),
    readRows<Recipe>(collection(db, "users", uid, "recipes")),
  ]);
  return {
    settings: settings.exists()
      ? (settings.data() as NutritionBackup["settings"])
      : null,
    entries: entries.sort(
      (a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt,
    ),
    recipes: recipes.sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export function backupFileName(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `gym-backup-${date}.json`;
}

export function downloadBackup(backup: Backup): void {
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = backupFileName(new Date());
  document.body.append(link);
  link.click();
  link.remove();
  // Revoking immediately can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

// Server reads only: a cached read offline could silently drop data from a backup.
async function readRows<T>(ref: CollectionReference): Promise<T[]> {
  const snapshot = await getDocsFromServer(ref);
  return snapshot.docs.map((row) => row.data() as T);
}

function sortExercises(exercises: RoutineExercise[]): RoutineExercise[] {
  return exercises.sort((a, b) => a.order - b.order);
}

function bySetPosition(a: LoggedSet, b: LoggedSet): number {
  if (a.exerciseId !== b.exerciseId)
    return a.exerciseId < b.exerciseId ? -1 : 1;
  return a.index - b.index;
}
