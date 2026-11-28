import { collection, getDocs } from "firebase/firestore";
import { getDatabase } from "../../lib/firebase";
import type {
  LoggedSet,
  PastSession,
  RoutineExercise,
  Session,
} from "../../domain/workout";

export async function loadPastSessions(
  uid: string,
  sessions: Pick<Session, "id" | "startedAt">[],
  catalogIds?: string[],
): Promise<PastSession[]> {
  const read = <T>(sessionId: string, name: "exercises" | "sets") =>
    getDocs(
      collection(getDatabase(), "users", uid, "sessions", sessionId, name),
    ).then((snapshot) => snapshot.docs.map((doc) => doc.data() as T));
  const exerciseLists = await Promise.all(
    sessions.map(({ id }) => read<RoutineExercise>(id, "exercises")),
  );
  const matches = sessions.flatMap((session, position) => {
    const exercises = exerciseLists[position];
    const relevant =
      catalogIds === undefined ||
      exercises.some((exercise) => catalogIds.includes(exercise.catalogId));
    return relevant ? [{ session, exercises }] : [];
  });
  const setLists = await Promise.all(
    matches.map(({ session }) => read<LoggedSet>(session.id, "sets")),
  );
  return matches.map((match, position) => ({
    session: { status: "completed", startedAt: match.session.startedAt },
    exercises: match.exercises,
    sets: setLists[position],
  }));
}
