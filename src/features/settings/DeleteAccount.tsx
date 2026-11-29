import { useState } from "react";
import { deleteAccount } from "./accountErasure";

const confirmation = "DELETE";

export function DeleteAccount({ uid }: { uid: string }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await deleteAccount(uid, (done, total) =>
        setProgress(`Deleting ${done} of ${total} items…`),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Deleting the account failed. Try again.",
      );
      setProgress("");
      setBusy(false);
    }
  }

  return (
    <section className="settingsSection">
      <h2>Delete account</h2>
      <p>
        This permanently deletes your routines, workout history, training
        profile and sign-in account. It cannot be undone. Download a backup
        first if you want to keep a copy.
      </p>
      <label>
        Type DELETE to confirm
        <input
          value={typed}
          disabled={busy}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          onChange={(event) => setTyped(event.target.value)}
        />
      </label>
      <button
        className="danger"
        aria-describedby="delete-account-hint"
        disabled={busy || typed !== confirmation}
        onClick={() => void remove()}
      >
        {busy ? "Deleting…" : "Delete account"}
      </button>
      <p id="delete-account-hint" className="hint">
        Enabled after you type DELETE
      </p>
      {progress && (
        <p role="status" className="hint">
          {progress}
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  );
}
