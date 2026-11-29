import {
  doc,
  getDocFromServer,
  waitForPendingWrites,
} from "firebase/firestore";
import { getDatabase } from "./firebase";

interface Receipt {
  path: string;
  expected: Record<string, unknown>;
  token: string;
  rejected: boolean;
}
const receipts = new Map<string, Receipt[]>();
let writesBlocked = false;
function storageKey(uid: string) {
  return `gym.recovery.${uid}`;
}
function read(uid: string): Receipt[] {
  if (!receipts.has(uid)) {
    const saved =
      localStorage.getItem("gym.trusted") === "yes"
        ? sessionStorage.getItem(storageKey(uid))
        : null;
    receipts.set(uid, saved ? (JSON.parse(saved) as Receipt[]) : []);
  }
  return receipts.get(uid)!;
}
function store(uid: string, entries: Receipt[]) {
  receipts.set(uid, entries);
  if (localStorage.getItem("gym.trusted") === "yes")
    sessionStorage.setItem(storageKey(uid), JSON.stringify(entries));
  window.dispatchEvent(new Event("workout-recovery"));
}
export function blockWrites(blocked: boolean): void {
  writesBlocked = blocked;
}
export function assertWritable(): void {
  if (writesBlocked)
    throw new Error(
      "Changes are paused while your account is being signed out or deleted.",
    );
}
export function trackWrite(
  uid: string,
  changes: { path: string; expected: Record<string, unknown> }[],
  submit: () => Promise<void>,
): Promise<void> {
  assertWritable();
  const entries = [...read(uid)],
    tokens = new Set<string>();
  for (const change of changes) {
    const index = entries.findIndex((entry) => entry.path === change.path),
      previous = entries[index];
    const receipt = {
      ...change,
      expected: { ...previous?.expected, ...change.expected },
      token: crypto.randomUUID(),
      rejected: false,
    };
    tokens.add(receipt.token);
    if (index < 0) entries.push(receipt);
    else entries[index] = receipt;
  }
  // Receipts are never replayed. Firestore owns the queue; these values survive a rejected queue after reload.
  store(uid, entries);
  return submit().then(
    () => {
      store(
        uid,
        read(uid).filter((entry) => !tokens.has(entry.token)),
      );
    },
    (error: unknown) => {
      store(
        uid,
        read(uid).map((entry) =>
          tokens.has(entry.token) ? { ...entry, rejected: true } : entry,
        ),
      );
      throw error;
    },
  );
}
export function recoveryValues(uid: string): Receipt[] {
  return read(uid).filter((entry) => entry.rejected);
}
export async function reconcileRecovery(uid: string): Promise<void> {
  if (!navigator.onLine || !read(uid).length) return;
  const pending = [...read(uid)];
  await waitForPendingWrites(getDatabase());
  for (const receipt of pending) {
    if (!read(uid).some((entry) => entry.token === receipt.token)) continue;
    const current = await getDocFromServer(doc(getDatabase(), receipt.path));
    const data = current.data();
    const matches =
      data &&
      Object.entries(receipt.expected).every(
        ([key, value]) => JSON.stringify(data[key]) === JSON.stringify(value),
      );
    store(
      uid,
      read(uid).flatMap((entry) =>
        entry.token !== receipt.token
          ? [entry]
          : matches
            ? []
            : [{ ...entry, rejected: true }],
      ),
    );
  }
}
export function dismissRecovery(uid: string): void {
  store(
    uid,
    read(uid).filter((entry) => !entry.rejected),
  );
}
export function clearRecovery(uid: string): void {
  receipts.delete(uid);
  sessionStorage.removeItem(storageKey(uid));
}
