import { doc, runTransaction, updateDoc, writeBatch } from "firebase/firestore";
import { getDatabase, deviceId } from "../../lib/firebase";
import { assertWritable, trackWrite } from "../../lib/recovery";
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
  assertWritable();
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
  return {
    id,
    saved: trackWrite(
      uid,
      [
        {
          path: `users/${uid}/sessions/${id}`,
          expected: { ...snapshot.session },
        },
        ...snapshot.exercises.map((exercise) => ({
          path: `users/${uid}/sessions/${id}/exercises/${exercise.id}`,
          expected: { ...exercise },
        })),
      ],
      () => batch.commit(),
    ),
  };
}
export function saveSet(
  uid: string,
  session: Session,
  exercise: RoutineExercise,
  set: LoggedSet,
  startsRest: boolean,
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
  const restEndsAt = startsRest
    ? Date.now() + exercise.restSeconds * 1000
    : null;
  batch.update(doc(db, "users", uid, "sessions", session.id), { restEndsAt });
  return trackWrite(
    uid,
    [
      {
        path: `users/${uid}/sessions/${session.id}/sets/${set.id}`,
        expected: { ...set },
      },
      { path: `users/${uid}/sessions/${session.id}`, expected: { restEndsAt } },
    ],
    () => batch.commit(),
  );
}
export function updateSession(
  uid: string,
  session: Session,
  changes: Partial<Session>,
): Promise<void> {
  const fields = { ...changes, deviceId, writerVersion: session.writerVersion };
  return trackWrite(
    uid,
    [{ path: `users/${uid}/sessions/${session.id}`, expected: fields }],
    () =>
      updateDoc(
        doc(getDatabase(), "users", uid, "sessions", session.id),
        fields,
      ),
  );
}
export async function takeOverSession(uid: string, id: string): Promise<void> {
  assertWritable();
  const db = getDatabase(),
    ref = doc(db, "users", uid, "sessions", id);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (snapshot.data()?.status !== "active")
      throw new Error("This workout has already ended.");
    transaction.update(ref, {
      deviceId,
      writerVersion: Number(snapshot.data()!.writerVersion) + 1,
    });
  });
}
