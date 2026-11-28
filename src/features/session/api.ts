import { doc, runTransaction, updateDoc, writeBatch } from "firebase/firestore";
import { getDatabase, deviceId } from "../../lib/firebase";
import {
  startSession,
  validateSet,
  type Routine,
  type RoutineExercise,
  type Session,
  type LoggedSet,
} from "../../domain/workout";
export function beginSession(
  uid: string,
  routine: Routine,
  exercises: RoutineExercise[],
): { id: string; saved: Promise<void> } {
  const db = getDatabase(),
    id = crypto.randomUUID(),
    snapshot = startSession(routine, exercises, id, deviceId, Date.now()),
    batch = writeBatch(db);
  batch.set(doc(db, "users", uid, "sessions", id), snapshot.session);
  for (const exercise of snapshot.exercises)
    batch.set(
      doc(db, "users", uid, "sessions", id, "exercises", exercise.id),
      exercise,
    );
  return { id, saved: batch.commit() };
}
export function saveSet(
  uid: string,
  session: Session,
  exercise: RoutineExercise,
  set: LoggedSet,
): Promise<void> {
  validateSet(set.weightKg, set.reps);
  if (
    session.deviceId !== deviceId ||
    session.status !== "active" ||
    session.pausedAt !== null
  )
    throw new Error("Resume this workout on this device before logging a set.");
  const db = getDatabase(),
    batch = writeBatch(db);
  batch.set(doc(db, "users", uid, "sessions", session.id, "sets", set.id), set);
  batch.update(doc(db, "users", uid, "sessions", session.id), {
    restEndsAt: Date.now() + exercise.restSeconds * 1000,
  });
  return batch.commit();
}
export function updateSession(
  uid: string,
  sessionId: string,
  changes: Partial<Session>,
): Promise<void> {
  return updateDoc(doc(getDatabase(), "users", uid, "sessions", sessionId), {
    ...changes,
    deviceId,
  });
}
export async function takeOverSession(uid: string, id: string): Promise<void> {
  const db = getDatabase(),
    ref = doc(db, "users", uid, "sessions", id);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (snapshot.data()?.status !== "active")
      throw new Error("This workout has already ended.");
    transaction.update(ref, { deviceId });
  });
}
