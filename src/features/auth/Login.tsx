import { useState } from "react";
import {
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
} from "firebase/auth";
import { Dumbbell, ArrowRight } from "lucide-react";
import { auth, emulatorMode } from "../../lib/firebase";
export function Login() {
  const [trusted, setTrusted] = useState(
    localStorage.getItem("gym.trusted") === "yes",
  );
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function login(local: boolean) {
    setBusy(true);
    setError("");
    localStorage.setItem("gym.trusted", trusted ? "yes" : "no");
    try {
      const provider = new GoogleAuthProvider();
      if (local && emulatorMode) {
        if (!/^[a-zA-Z0-9-]{1,64}$/.test(name))
          throw new Error(
            "Use 1–64 letters, numbers or hyphens for a local test name.",
          );
        await signInWithCredential(
          auth,
          GoogleAuthProvider.credential(
            JSON.stringify({
              sub: name,
              email: `${name}@example.test`,
              email_verified: true,
              name,
            }),
          ),
        );
      } else {
        await signInWithPopup(auth, provider);
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Sign-in failed. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <div className="brand">
        <Dumbbell size={26} /> Workout journal
      </div>
      <h1>
        Make every
        <br />
        set count.
      </h1>
      <p>
        Your routines, your pace.
        <br />A simple place to keep getting stronger.
      </p>
      <label className="check">
        <input
          type="checkbox"
          checked={trusted}
          onChange={(event) => setTrusted(event.target.checked)}
        />
        Keep workouts on this trusted device
      </label>
      <p className="hint">
        Enables offline recovery. Leave unchecked on a shared device.
      </p>
      <button disabled={busy} onClick={() => void login(false)}>
        Continue with Google <ArrowRight size={18} />
      </button>
      {emulatorMode && (
        <section className="localAccount">
          <h2>Local test environment</h2>
          <p className="hint">
            Uses Firebase emulators. No real Google account is needed.
          </p>
          <label>
            Local test name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="off"
              maxLength={64}
            />
          </label>
          <button
            className="secondary"
            disabled={busy || !name.trim()}
            onClick={() => void login(true)}
          >
            Enter local test account
          </button>
        </section>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </main>
  );
}
