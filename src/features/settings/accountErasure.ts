import {
  deleteUser,
  GoogleAuthProvider,
  reauthenticateWithPopup,
} from "firebase/auth";
import { FirebaseError } from "firebase/app";
import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  waitForPendingWrites,
  writeBatch,
  type DocumentReference,
  type Query,
} from "firebase/firestore";
import { auth, clearLocalData, getDatabase } from "../../lib/firebase";
import { assertWritable, blockWrites } from "../../lib/recovery";
import { withTimeout } from "./restore";

const maxBatchDeletes = 400;
const recentSignInMs = 5 * 60 * 1000;

/** True when the last sign-in is unknown or more than 5 minutes old, so deleteUser would be refused. */
export function needsReauth(
  lastSignInTime: string | undefined,
  now: number,
): boolean {
  const signedInAt = lastSignInTime ? Date.parse(lastSignInTime) : NaN;
  return Number.isNaN(signedInAt) || now - signedInAt > recentSignInMs;
}

export function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let start = 0; start < items.length; start += size)
    chunks.push(items.slice(start, start + size));
  return chunks;
}

/** Every document under the user, children before parents, so no batch deletes a parent first. */
async function listUserDocuments(uid: string): Promise<DocumentReference[]> {
  const db = getDatabase();
  const refsOf = async (parent: Query): Promise<DocumentReference[]> =>
    (await getDocsFromServer(parent)).docs.map((snapshot) => snapshot.ref);
  const withChildren = async (
    parents: DocumentReference[],
    children: string[],
  ): Promise<DocumentReference[]> =>
    (
      await Promise.all(
        parents.map(async (parent) => [
          ...(
            await Promise.all(
              children.map((name) => refsOf(collection(parent, name))),
            )
          ).flat(),
          parent,
        ]),
      )
    ).flat();
  const [sessions, routines, foodEntries, recipes, weights] = await Promise.all(
    [
      refsOf(collection(db, "users", uid, "sessions")),
      refsOf(collection(db, "users", uid, "routines")),
      refsOf(collection(db, "users", uid, "foodEntries")),
      refsOf(collection(db, "users", uid, "recipes")),
      refsOf(collection(db, "users", uid, "weights")),
    ],
  );
  const refs = (
    await Promise.all([
      withChildren(sessions, ["sets", "exercises"]),
      withChildren(routines, ["exercises"]),
    ])
  ).flat();
  refs.push(...foodEntries, ...recipes, ...weights);
  for (const name of ["profile", "nutrition"]) {
    const settings = doc(db, "users", uid, "settings", name);
    if ((await getDocFromServer(settings)).exists()) refs.push(settings);
  }
  return refs;
}

/**
 * Erases the account's cloud data, then the sign-in account, then this device's cache.
 * Online only: each batch is awaited so a failure stops here instead of queuing offline deletes.
 */
export async function deleteAccount(
  uid: string,
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  assertWritable();
  if (!navigator.onLine)
    throw new Error("Reconnect before deleting your account.");
  const user = auth.currentUser;
  if (!user || user.uid !== uid) throw new Error("Sign in again to continue.");
  // First await, so the popup still counts as a response to the click.
  if (needsReauth(user.metadata.lastSignInTime, Date.now())) {
    if (!user.providerData.some((info) => info.providerId === "google.com"))
      throw new Error(
        "For your security, sign out and sign in again, then delete your account within 5 minutes.",
      );
    await reauthenticateWithPopup(user, new GoogleAuthProvider());
  }
  blockWrites(true);
  let accountGone = false;
  try {
    const syncMessage = "Reconnect and let your changes sync, then try again.";
    await withTimeout(waitForPendingWrites(getDatabase()), syncMessage).catch(
      (cause: unknown) => {
        throw new Error(syncMessage, { cause });
      },
    );
    const refs = await listUserDocuments(uid);
    onProgress?.(0, refs.length);
    let done = 0;
    try {
      for (const group of chunk(refs, maxBatchDeletes)) {
        const batch = writeBatch(getDatabase());
        for (const ref of group) batch.delete(ref);
        await withTimeout(batch.commit(), "Connection lost while deleting.");
        onProgress?.((done += group.length), refs.length);
      }
    } catch (cause) {
      throw new Error(
        `Deletion stopped: ${cause instanceof Error ? cause.message : "unknown error"}. Some data may already be deleted. Run Delete again to finish.`,
        { cause },
      );
    }
    try {
      await deleteUser(user);
      accountGone = true;
    } catch (cause) {
      throw new Error(
        cause instanceof FirebaseError &&
          cause.code === "auth/requires-recent-login"
          ? "Your workout data is deleted, but your sign-in was too long ago to remove the account. Sign out, sign in again and retry."
          : "Your workout data is deleted, but the account could not be removed. Check your connection and retry.",
        { cause },
      );
    }
  } catch (error) {
    blockWrites(false);
    throw error;
  } finally {
    if (accountGone) {
      try {
        await clearLocalData(uid);
        for (const key of Object.keys(localStorage))
          if (key.startsWith("gym.")) localStorage.removeItem(key);
      } finally {
        location.assign("/");
      }
    }
  }
}
