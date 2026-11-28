import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signOut } from "firebase/auth";
import {
  clearIndexedDbPersistence,
  connectFirestoreEmulator,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentSingleTabManager,
  terminate,
  waitForPendingWrites,
  type Firestore,
} from "firebase/firestore";

export const emulatorMode = import.meta.env.VITE_USE_EMULATORS !== "false";
const config = emulatorMode
  ? {
      apiKey: "demo-key",
      authDomain: "demo-gym-tracker.firebaseapp.com",
      projectId: "demo-gym-tracker",
      appId: "demo-gym-tracker",
    }
  : {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
    };
if (emulatorMode && !["localhost", "127.0.0.1"].includes(location.hostname))
  throw new Error(
    "Local emulator mode only runs on localhost. Configure Firebase before hosting.",
  );
if (!config.apiKey || !config.projectId || !config.authDomain || !config.appId)
  throw new Error(
    "Firebase web configuration is incomplete. Check .env.local.",
  );
const app = initializeApp(config);
export const auth = getAuth(app);
if (emulatorMode)
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
let database: Firestore | undefined;
export function getDatabase(): Firestore {
  if (!database) {
    database = initializeFirestore(app, {
      localCache:
        localStorage.getItem("gym.trusted") === "yes"
          ? persistentLocalCache({ tabManager: persistentSingleTabManager({}) })
          : memoryLocalCache(),
    });
    if (emulatorMode) connectFirestoreEmulator(database, "127.0.0.1", 8080);
  }
  return database;
}
export async function signOutAndClear(): Promise<void> {
  if (!navigator.onLine)
    throw new Error(
      "Reconnect before signing out so queued workout changes can be saved.",
    );
  if (database) {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        waitForPendingWrites(database),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () =>
              reject(
                new Error(
                  "Changes are still waiting for the cloud. Reconnect and try signing out again.",
                ),
              ),
            8000,
          );
        }),
      ]);
    } finally {
      clearTimeout(timeout);
    }
    await terminate(database);
    await clearIndexedDbPersistence(database);
  }
  await signOut(auth);
  location.assign("/");
}
export const deviceId =
  sessionStorage.getItem("gym.device") ?? crypto.randomUUID();
sessionStorage.setItem("gym.device", deviceId);
