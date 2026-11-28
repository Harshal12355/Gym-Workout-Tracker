import { useState } from "react";
import { toUnit, type Unit } from "../../domain/workout";
import { buildBackup, downloadBackup } from "./backup";
import { readDefaultUnit, saveDefaultUnit } from "./preferences";

export function Settings({ uid }: { uid: string }) {
  const [unit, setUnit] = useState<Unit>(readDefaultUnit);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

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
      <section className="settingsSection">
        <h2>Backup</h2>
        <p>Download every routine and workout as a JSON file.</p>
        <button disabled={busy} onClick={() => void download()}>
          {busy ? "Preparing backup…" : "Download backup"}
        </button>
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
        <p className="hint">
          Restore is not available yet; keep the file somewhere safe.
        </p>
      </section>
    </>
  );
}
