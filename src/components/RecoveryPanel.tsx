import { useEffect, useState } from "react";
import {
  dismissRecovery,
  reconcileRecovery,
  recoveryValues,
} from "../lib/recovery";
export function RecoveryPanel({ uid }: { uid: string }) {
  const [values, setValues] = useState(() => recoveryValues(uid));
  const [error, setError] = useState("");
  useEffect(() => {
    const update = () => setValues([...recoveryValues(uid)]);
    const reconcile = () => {
      void reconcileRecovery(uid).catch((cause: unknown) =>
        setError(
          cause instanceof Error
            ? cause.message
            : "Could not verify queued changes.",
        ),
      );
    };
    window.addEventListener("workout-recovery", update);
    window.addEventListener("online", reconcile);
    reconcile();
    return () => {
      window.removeEventListener("workout-recovery", update);
      window.removeEventListener("online", reconcile);
    };
  }, [uid]);
  if (!values.length)
    return error ? (
      <p role="alert" className="error">
        Recovery check: {error}. Reconnect and reload to verify saved changes.
      </p>
    ) : null;
  function download() {
    const url = URL.createObjectURL(
      new Blob(
        [JSON.stringify({ schemaVersion: 1, changes: values }, null, 2)],
        { type: "application/json" },
      ),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "workout-recovery.json";
    link.click();
    URL.revokeObjectURL(url);
  }
  return (
    <section className="recovery">
      <h2>Review unsaved changes</h2>
      <p>
        These queued changes were rejected or replaced. Their submitted values
        are kept here so you can recover them. Check the workout before
        dismissing this notice.
      </p>
      <pre data-testid="recovery-values">
        {JSON.stringify(
          values.map(({ path, expected }) => ({ path, values: expected })),
          null,
          2,
        )}
      </pre>
      <div className="actions">
        <button onClick={download}>Download recovery data</button>
        <button className="secondary" onClick={() => dismissRecovery(uid)}>
          I reviewed these changes
        </button>
      </div>
    </section>
  );
}
