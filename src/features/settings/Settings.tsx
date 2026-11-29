import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toUnit, type Unit } from "../../domain/workout";
import { buildBackup, downloadBackup, type Backup } from "./backup";
import {
  parseBackup,
  restoreBackup,
  restorableSessions,
  type RestoreResult,
} from "./restore";
import { DeleteAccount } from "./DeleteAccount";
import { readDefaultUnit, saveDefaultUnit } from "./preferences";
import { TrainingProfile } from "./TrainingProfile";

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

function describeRestore(result: RestoreResult): string {
  const skippedActive = result.sessionsActive
    ? ` ${count(result.sessionsActive, "in-progress workout")} skipped.`
    : "";
  const food =
    result.entriesRestored ||
    result.entriesExisting ||
    result.recipesRestored ||
    result.recipesExisting
      ? ` Food: restored ${count(result.entriesRestored, "entry").replace("entrys", "entries")} and ${count(result.recipesRestored, "recipe")}; already there: ${count(result.entriesExisting, "entry").replace("entrys", "entries")}, ${count(result.recipesExisting, "recipe")}.`
      : "";
  const weights =
    result.weightsRestored || result.weightsExisting
      ? ` Weights: restored ${count(result.weightsRestored, "day")}; already there: ${count(result.weightsExisting, "day")}.`
      : "";
  return `Restored ${count(result.routinesRestored, "routine")} and ${count(result.sessionsRestored, "workout")}. Already in your account: ${count(result.routinesExisting, "routine")}, ${count(result.sessionsExisting, "workout")}.${skippedActive}${food}${weights}`;
}

const maxBackupBytes = 20 * 1024 * 1024;

function restoreFailure(cause: unknown): string {
  if ((cause as { code?: unknown } | null)?.code === "permission-denied")
    return "your account is not allowed to write this data";
  return cause instanceof Error ? cause.message : "Unknown error";
}

export function Settings({ uid }: { uid: string }) {
  const [unit, setUnit] = useState<Unit>(readDefaultUnit);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Backup | null>(null);
  const [progress, setProgress] = useState("");
  const restoreButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (pending) restoreButton.current?.focus();
  }, [pending]);

  function changeUnit(value: string) {
    const next = toUnit(value);
    setUnit(next);
    saveDefaultUnit(next);
  }

  async function download() {
    setBusy(true);
    setStatus("");
    setError("");
    try {
      const backup = await buildBackup(uid);
      downloadBackup(backup);
      setStatus(
        `Backup downloaded: ${backup.routines.length} routines, ${backup.sessions.length} workouts.`,
      );
    } catch (cause) {
      setError(
        `Backup failed: ${cause instanceof Error ? cause.message : "Unknown error"}. Reconnect and try again.`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function choose(input: HTMLInputElement) {
    const file = input.files?.[0];
    // Clearing the value lets the same file be chosen again after Cancel.
    input.value = "";
    setStatus("");
    setError("");
    setPending(null);
    if (!file) return;
    if (file.size > maxBackupBytes) {
      setError(
        "This backup cannot be restored: the file is larger than 20 MB.",
      );
      return;
    }
    try {
      setPending(parseBackup(await file.text()));
    } catch (cause) {
      setError(
        `This backup cannot be restored: ${cause instanceof Error ? cause.message : "Unknown error"}`,
      );
    }
  }

  async function restore(backup: Backup) {
    setBusy(true);
    setPending(null);
    let reached = { done: 0, total: 0 };
    try {
      const result = await restoreBackup(uid, backup, (done, total) => {
        reached = { done, total };
        setProgress(`Restoring ${done} of ${total}…`);
      });
      setStatus(describeRestore(result));
    } catch (cause) {
      setError(
        `Restore stopped after ${reached.done} of ${reached.total} items: ${restoreFailure(cause)}. Restoring the same file again continues where it stopped.`,
      );
    } finally {
      setProgress("");
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Settings</h1>
      <p>Choose device defaults and keep a copy of your workouts.</p>
      <section className="settingsSection">
        <h2>Default weight unit</h2>
        <label>
          Default unit for new routines
          <select
            value={unit}
            onChange={(event) => changeUnit(event.target.value)}
          >
            <option value="kg">Kilograms (kg)</option>
            <option value="lb">Pounds (lb)</option>
          </select>
        </label>
        <p className="hint">Existing routines keep their unit.</p>
      </section>
      <TrainingProfile uid={uid} />
      <section className="settingsSection">
        <h2>Nutrition targets</h2>
        <p>Set your daily calorie and macro targets for the Food tab.</p>
        <Link className="button secondary" to="/food/setup">
          Nutrition setup
        </Link>
      </section>
      <section className="settingsSection">
        <h2>Backup</h2>
        <p>Download every routine and workout as a JSON file.</p>
        <button disabled={busy} onClick={() => void download()}>
          {busy ? "Preparing backup…" : "Download backup"}
        </button>
        <label>
          Restore from backup
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(event) => void choose(event.currentTarget)}
          />
        </label>
        {pending && (
          <div>
            <p role="status">
              This backup has {count(pending.routines.length, "routine")} and{" "}
              {count(restorableSessions(pending).length, "workout")}. Restore
              adds the ones that are not already in your account. Nothing is
              deleted.
            </p>
            <button
              ref={restoreButton}
              disabled={busy}
              onClick={() => void restore(pending)}
            >
              Restore
            </button>
            <button disabled={busy} onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        )}
        {progress && (
          <p role="status" className="hint">
            {progress}
          </p>
        )}
        {status && (
          <p role="status" className="hint">
            {status}
          </p>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </section>
      <DeleteAccount uid={uid} />
    </>
  );
}
