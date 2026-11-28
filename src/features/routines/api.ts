import { collection, doc, writeBatch } from "firebase/firestore";
import { trackWrite } from "../../lib/recovery";
import { getDatabase } from "../../lib/firebase";
import {
  normalizeSupersets,
  validateExercise,
  type Routine,
  type RoutineExercise,
} from "../../domain/workout";
export function saveRoutine(
  uid: string,
  routine: Routine,
  routineExercises: RoutineExercise[],
  removed: string[],
): Promise<void> {
  if (!routine.name.trim() || routine.name.length > 160)
    throw new Error("Give this routine a name of 1–160 characters.");
  if (!routineExercises.length || routineExercises.length > 50)
    throw new Error("Choose 1–50 exercises.");
  const exercises = normalizeSupersets(routineExercises);
  exercises.forEach(validateExercise);
  const db = getDatabase(),
    batch = writeBatch(db),
    ref = doc(db, "users", uid, "routines", routine.id);
  batch.set(ref, { ...routine, name: routine.name.trim() });
  for (const exercise of exercises)
    batch.set(doc(collection(ref, "exercises"), exercise.id), exercise);
  for (const id of removed) batch.delete(doc(collection(ref, "exercises"), id));
  return trackWrite(
    uid,
    [
      {
        path: `users/${uid}/routines/${routine.id}`,
        expected: { ...routine, name: routine.name.trim() },
      },
      ...exercises.map((exercise) => ({
        path: `users/${uid}/routines/${routine.id}/exercises/${exercise.id}`,
        expected: { ...exercise },
      })),
    ],
    () => batch.commit(),
  );
}
